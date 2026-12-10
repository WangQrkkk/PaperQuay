import clsx from 'clsx';
import { useRef, useState, type DragEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAppLocale, useLocaleText } from '../../../i18n/uiLanguage';
import type {
  LiteratureCategory,
  LiteratureTag,
} from '../../../types/library';
import { useWheelScrollDelegate } from '../../../hooks/useWheelScrollDelegate';
import {
  categoryIcon,
  categoryDisplayName,
  type FlatLiteratureCategory,
} from '../literatureUi';

interface LiteratureCategorySidebarProps {
  categories: FlatLiteratureCategory[];
  selectedCategoryId: string | null;
  tags?: LiteratureTag[];
  selectedTagId?: string | null;
  onSelectTag?: (tagId: string | null) => void;
  onCreateCategory: (parentCategory?: LiteratureCategory | null) => void;
  onSelectCategory: (categoryId: string) => void;
  onRenameCategory: (category: LiteratureCategory) => void;
  onDeleteCategory: (category: LiteratureCategory) => void;
  onCategoryMove: (categoryId: string, parentId: string | null) => void;
  externalDragOverCategoryId?: string | null;
  onCategoryDrop: (
    event: DragEvent<HTMLButtonElement>,
    category: LiteratureCategory,
  ) => void;
  onClose?: () => void;
}

interface CategoryContextMenuState {
  x: number;
  y: number;
  category: FlatLiteratureCategory | null;
}

const TAG_DOT_COLORS = [
  '#0d9488',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f59e0b',
  '#10b981',
];

function tagDotColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return TAG_DOT_COLORS[Math.abs(hash) % TAG_DOT_COLORS.length];
}

export default function LiteratureCategorySidebar({
  categories,
  selectedCategoryId,
  tags = [],
  selectedTagId = null,
  onSelectTag,
  onCreateCategory,
  onSelectCategory,
  onRenameCategory,
  onDeleteCategory,
  onCategoryMove,
  externalDragOverCategoryId = null,
  onCategoryDrop,
  onClose,
}: LiteratureCategorySidebarProps) {
  const l = useLocaleText();
  const locale = useAppLocale();
  const rootRef = useRef<HTMLElement | null>(null);
  const handleWheelCapture = useWheelScrollDelegate({ rootRef });
  const [contextMenu, setContextMenu] = useState<CategoryContextMenuState | null>(null);
  const [collapsedCategoryIds, setCollapsedCategoryIds] = useState<Set<string>>(() => new Set());
  const [draggingCategoryId, setDraggingCategoryId] = useState<string | null>(null);
  const [dragOverCategoryId, setDragOverCategoryId] = useState<string | null>(null);
  const [rootDragOver, setRootDragOver] = useState(false);

  const categoryIdsWithChildren = new Set(
    categories
      .filter((category) => category.parentId)
      .map((category) => category.parentId as string),
  );
  const visibleCategories = (() => {
    let collapsedDepth: number | null = null;

    return categories.filter((category) => {
      if (collapsedDepth !== null) {
        if (category.depth > collapsedDepth) {
          return false;
        }

        collapsedDepth = null;
      }

      if (!category.isSystem && collapsedCategoryIds.has(category.id)) {
        collapsedDepth = category.depth;
      }

      return true;
    });
  })();
  const systemCategories = visibleCategories.filter(
    (category) => category.isSystem || category.systemKey,
  );
  const userCategories = visibleCategories.filter(
    (category) => !category.isSystem && !category.systemKey,
  );
  const contextMenuCategoryHasChildren =
    contextMenu?.category ? categoryIdsWithChildren.has(contextMenu.category.id) : false;

  const toggleCategoryCollapse = (categoryId: string) => {
    setCollapsedCategoryIds((current) => {
      const next = new Set(current);

      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }

      return next;
    });
  };

  const expandCategory = (categoryId: string) => {
    setCollapsedCategoryIds((current) => {
      if (!current.has(categoryId)) {
        return current;
      }

      const next = new Set(current);
      next.delete(categoryId);
      return next;
    });
  };

  const openContextMenu = (
    event: MouseEvent,
    category: FlatLiteratureCategory | null,
  ) => {
    event.preventDefault();
    setContextMenu({
      x: Math.max(12, Math.min(event.clientX, window.innerWidth - 232)),
      y: Math.max(12, Math.min(event.clientY, window.innerHeight - (category && !category.isSystem ? 168 : 60))),
      category,
    });
  };

  const closeContextMenu = () => {
    setContextMenu(null);
  };

  const handleCategoryDragStart = (
    event: DragEvent<HTMLButtonElement>,
    category: LiteratureCategory,
  ) => {
    if (category.isSystem) {
      event.preventDefault();
      return;
    }

    setDraggingCategoryId(category.id);
    event.dataTransfer.setData('application/x-paperquay-category-id', category.id);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleCategoryDragEnd = () => {
    setDraggingCategoryId(null);
    setDragOverCategoryId(null);
    setRootDragOver(false);
  };

  const handleCategoryRowDrop = (
    event: DragEvent<HTMLButtonElement>,
    category: LiteratureCategory,
  ) => {
    event.preventDefault();
    setDragOverCategoryId(null);
    setRootDragOver(false);

    const draggedCategoryId = event.dataTransfer.getData('application/x-paperquay-category-id');

    if (draggedCategoryId) {
      if (!category.isSystem && draggedCategoryId !== category.id) {
        onCategoryMove(draggedCategoryId, category.id);
      }
      return;
    }

    onCategoryDrop(event, category);
  };

  const handleRootDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOverCategoryId(null);
    setRootDragOver(false);

    const draggedCategoryId = event.dataTransfer.getData('application/x-paperquay-category-id');

    if (draggedCategoryId) {
      onCategoryMove(draggedCategoryId, null);
    }
  };

  const hasDragType = (event: DragEvent, type: string) =>
    Array.from(event.dataTransfer.types).includes(type);

  const renderCategoryRow = (category: FlatLiteratureCategory) => {
    const hasChildren = categoryIdsWithChildren.has(category.id);
    const collapsed = hasChildren && collapsedCategoryIds.has(category.id);
    const canDropOnCategory = !category.isSystem;
    const dragOver = dragOverCategoryId === category.id || externalDragOverCategoryId === category.id;
    const isSelected = selectedCategoryId === category.id && !selectedTagId;

    return (
      <div key={category.id} className="group flex items-center">
        <button
          type="button"
          data-paperquay-category-drop-id={!category.isSystem ? category.id : undefined}
          data-paperquay-category-name={!category.isSystem ? category.name : undefined}
          draggable={!category.isSystem}
          onDragStart={(event) => handleCategoryDragStart(event, category)}
          onDragEnd={handleCategoryDragEnd}
          onClick={() => {
            onSelectTag?.(null);
            onSelectCategory(category.id);
          }}
          onContextMenu={(event) => openContextMenu(event, category)}
          onDoubleClick={() => {
            if (hasChildren && !category.isSystem) {
              toggleCategoryCollapse(category.id);
            }
          }}
          onDragOver={(event) => {
            if (
              canDropOnCategory &&
              (hasDragType(event, 'application/x-paperquay-category-id') ||
                hasDragType(event, 'application/x-paperquay-paper-id') ||
                hasDragType(event, 'text/plain'))
            ) {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setDragOverCategoryId(category.id);
            }
          }}
          onDragLeave={(event) => {
            const nextTarget = event.relatedTarget;

            if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
              setDragOverCategoryId((current) => (current === category.id ? null : current));
            }
          }}
          onDrop={(event) => {
            setDraggingCategoryId(null);
            handleCategoryRowDrop(event, category);
          }}
          className={clsx(
            'flex min-w-0 flex-1 items-center justify-between rounded-[10px] px-2.5 py-[7px] text-left text-[13px] transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]',
            draggingCategoryId === category.id && 'opacity-45',
            dragOver
              ? 'bg-[var(--pq-accent-soft)] font-medium text-[var(--pq-accent)] ring-1 ring-[var(--pq-accent-border-strong)]'
              : isSelected
                ? 'bg-[var(--pq-accent-soft)] font-medium text-[var(--pq-accent)]'
                : 'text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
          )}
          style={{ paddingLeft: `${10 + category.depth * 16}px` }}
          aria-expanded={hasChildren ? !collapsed : undefined}
        >
          <span className="flex min-w-0 items-center gap-2">
            {hasChildren && !category.isSystem ? (
              <span
                role="button"
                tabIndex={0}
                onClick={(event) => {
                  event.stopPropagation();
                  toggleCategoryCollapse(category.id);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    toggleCategoryCollapse(category.id);
                  }
                }}
                title={collapsed ? l('展开分类', 'Expand category') : l('折叠分类', 'Collapse category')}
                className={clsx(
                  'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition hover:bg-[var(--pq-hover)]',
                  isSelected ? 'text-[var(--pq-accent)]' : 'text-[var(--pq-text-faint)]',
                )}
              >
                <ChevronRight
                  className={clsx('h-3 w-3 transition-transform', !collapsed && 'rotate-90')}
                  strokeWidth={2.1}
                />
              </span>
            ) : null}
            <span
              className={clsx(
                'shrink-0',
                isSelected ? 'text-[var(--pq-accent)]' : 'text-[var(--pq-text-faint)] group-hover:text-[var(--pq-text-muted)]',
              )}
            >
              {categoryIcon(category)}
            </span>
            <span className="truncate">{categoryDisplayName(category, locale)}</span>
          </span>
          <span
            className={clsx(
              'ml-2 shrink-0 text-[11.5px] font-medium tabular-nums',
              isSelected ? 'text-[var(--pq-accent)]' : 'text-[var(--pq-text-faint)]',
            )}
          >
            {category.paperCount}
          </span>
        </button>
      </div>
    );
  };

  return (
    <aside
      ref={rootRef}
      onWheelCapture={handleWheelCapture}
      className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pq-sidebar)] select-none"
    >
      <div
        data-wheel-scroll-target
        className="h-0 min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2.5 py-2"
      >
        <div className="mb-4">
          <div className="mb-1 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-medium text-[var(--pq-text-faint)]">
              {l('文库', 'Library')}
            </span>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="pq-icon-button h-6 w-6"
                title={l('收起侧栏', 'Close Sidebar')}
                aria-label={l('收起侧栏', 'Close Sidebar')}
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>
            ) : null}
          </div>
          <div className="space-y-0.5">
            {systemCategories.map(renderCategoryRow)}
          </div>
        </div>

        <div
          className={clsx(
            'mb-4 rounded-[12px] transition-all duration-[180ms]',
            rootDragOver && 'bg-[var(--pq-accent-soft)] p-1 ring-1 ring-[var(--pq-accent-ring)]',
          )}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('application/x-paperquay-category-id')) {
              event.preventDefault();
              setRootDragOver(true);
            }
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setRootDragOver(false);
            }
          }}
          onDrop={handleRootDrop}
          onContextMenu={(event) => openContextMenu(event, null)}
        >
          <div className="mb-1 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-medium text-[var(--pq-text-faint)]">
              {l('研究分类', 'Collections')}
            </span>
            <button
              type="button"
              onClick={() => onCreateCategory(null)}
              className="pq-icon-button h-6 w-6"
              title={l('新建分类（右键也可新建）', 'New Category')}
              aria-label={l('新建分类', 'New Category')}
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
          {draggingCategoryId ? (
            <div
              className={clsx(
                'mx-1.5 mb-1.5 rounded-[10px] border border-dashed px-2.5 py-1.5 text-center text-[11px] font-medium transition-all duration-[180ms]',
                rootDragOver
                  ? 'border-[var(--pq-accent)] bg-[var(--pq-accent-soft)] text-[var(--pq-accent)]'
                  : 'border-[var(--pq-border-strong)] bg-[var(--pq-surface-1)]/60 text-[var(--pq-text-muted)]',
              )}
            >
              {l('松开鼠标移至顶层分类', 'Drop here to move to top level')}
            </div>
          ) : null}
          {userCategories.length > 0 ? (
            <div className="space-y-0.5">
              {userCategories.map(renderCategoryRow)}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onCreateCategory(null)}
              className="w-full rounded-[10px] px-2.5 py-2 text-left text-[11.5px] text-[var(--pq-text-faint)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text-muted)]"
            >
              {l('右键或点击 + 新建分类', 'Right-click or + to add')}
            </button>
          )}
        </div>

        {tags.length > 0 ? (
          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between px-2.5">
              <span className="text-[11px] font-medium text-[var(--pq-text-faint)]">
                {l('标签', 'Tags')}
              </span>
              {selectedTagId ? (
                <button
                  type="button"
                  onClick={() => onSelectTag?.(null)}
                  className="text-[10.5px] font-medium text-[var(--pq-accent)] hover:underline"
                >
                  {l('清除', 'Clear')}
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5 px-1.5">
              {tags.map((tag) => {
                const active = selectedTagId === tag.id;
                const dotColor = tagDotColor(tag.name);

                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectTag?.(active ? null : tag.id)}
                    className={clsx(
                      'inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                      active
                        ? 'bg-[var(--pq-accent-soft)] text-[var(--pq-accent)] ring-1 ring-[var(--pq-accent-ring)]'
                        : 'bg-[var(--pq-surface-1)]/75 text-[var(--pq-text-muted)] hover:bg-[var(--pq-surface-1)] hover:text-[var(--pq-text)] dark:bg-white/[0.05] dark:hover:bg-white/[0.09]',
                    )}
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span className="truncate">#{tag.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {contextMenu ? createPortal(
        <div
          className="fixed inset-0 z-[10000]"
          onClick={closeContextMenu}
          onContextMenu={(event) => {
            event.preventDefault();
            closeContextMenu();
          }}
        >
          <div
            className="pq-acrylic min-w-48 overflow-hidden p-1.5"
            style={{
              left: contextMenu.x,
              top: contextMenu.y,
              position: 'fixed',
            }}
            onClick={(event) => event.stopPropagation()}
          >
            {contextMenu.category && !contextMenu.category.isSystem ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const category = contextMenu.category;

                    if (category) {
                      expandCategory(category.id);
                      onCreateCategory(category);
                    }
                    closeContextMenu();
                  }}
                  className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[13px] text-[var(--pq-text)] transition hover:bg-[var(--pq-hover)]"
                >
                  <FolderPlus className="h-4 w-4 text-[var(--pq-accent)]" strokeWidth={1.9} />
                  {l('新建子分类', 'New Subcategory')}
                </button>
                {contextMenuCategoryHasChildren ? (
                  <button
                    type="button"
                    onClick={() => {
                      const category = contextMenu.category;

                      if (category) {
                        toggleCategoryCollapse(category.id);
                      }
                      closeContextMenu();
                    }}
                    className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[13px] text-[var(--pq-text)] transition hover:bg-[var(--pq-hover)]"
                  >
                    <ChevronRight
                      className={clsx(
                        'h-4 w-4 text-[var(--pq-text-muted)] transition-transform',
                        !collapsedCategoryIds.has(contextMenu.category.id) && 'rotate-90',
                      )}
                      strokeWidth={1.9}
                    />
                    {collapsedCategoryIds.has(contextMenu.category.id)
                      ? l('展开分类', 'Expand Category')
                      : l('折叠分类', 'Collapse Category')}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    const category = contextMenu.category;

                    if (category) {
                      onRenameCategory(category);
                    }
                    closeContextMenu();
                  }}
                  className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[13px] text-[var(--pq-text)] transition hover:bg-[var(--pq-hover)]"
                >
                  <Pencil className="h-4 w-4 text-[var(--pq-text-muted)]" strokeWidth={1.9} />
                  {l('重命名分类', 'Rename Category')}
                </button>
                <div className="my-1 border-t border-[var(--pq-border-subtle)]" />
                <button
                  type="button"
                  onClick={() => {
                    const category = contextMenu.category;

                    if (category) {
                      onDeleteCategory(category);
                    }
                    closeContextMenu();
                  }}
                  className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[13px] text-[var(--pq-danger)] transition hover:bg-[var(--pq-error-bg)]"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                  {l('删除分类', 'Delete Category')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onCreateCategory(null);
                  closeContextMenu();
                }}
                className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[13px] text-[var(--pq-text)] transition hover:bg-[var(--pq-hover)]"
              >
                <FolderPlus className="h-4 w-4 text-[var(--pq-accent)]" strokeWidth={1.9} />
                {l('新建顶层分类', 'New Root Category')}
              </button>
            )}
          </div>
        </div>,
        document.body,
      ) : null}
    </aside>
  );
}
