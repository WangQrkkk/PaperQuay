import clsx from 'clsx';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpDown,
  BookOpenText,
  Check,
  ChevronDown,
  FilePlus2,
  FileText,
  FolderInput,
  GripVertical,
  Languages,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useAppLocale, useLocaleText } from '../../../i18n/uiLanguage';
import { useWheelScrollDelegate } from '../../../hooks/useWheelScrollDelegate';
import type {
  ListPapersRequest,
  LiteratureCategory,
  LiteraturePaper,
  LiteratureTag,
} from '../../../types/library';
import type { PdfReadingHeatmap } from '../../../types/reader';
import {
  loadPaperHistoryMap,
  PAPER_READING_HEATMAP_UPDATED_EVENT,
} from '../../../utils/paperHistory';
import { formatReadingDuration } from '../../pdf/pdfReadingHeatmap';
import { paperAuthors } from '../literatureUi';

export interface LiteraturePaperListStatus {
  mineruParsed: boolean;
  overviewGenerated: boolean;
  checkingMineru?: boolean;
}

export type LiteraturePaperListSortBy = NonNullable<ListPapersRequest['sortBy']>;
export type LiteraturePaperListSortDirection = NonNullable<ListPapersRequest['sortDirection']>;
export type TitleDisplayMode = 'original' | 'bilingual' | 'translated';

interface LiteraturePaperListProps {
  loading: boolean;
  working: boolean;
  papers: LiteraturePaper[];
  tags: LiteratureTag[];
  userCategories?: LiteratureCategory[];
  selectedTagId: string | null;
  paperStatuses: Record<string, LiteraturePaperListStatus>;
  showReadingHeatmap?: boolean;
  selectedPaper: LiteraturePaper | null;
  selectedPaperIds?: string[];
  searchQuery: string;
  searchInputRef?: RefObject<HTMLInputElement>;
  sortBy: LiteraturePaperListSortBy;
  sortDirection: LiteraturePaperListSortDirection;
  titleDisplayMode: TitleDisplayMode;
  error?: string;
  onSearchQueryChange: (value: string) => void;
  onSortChange: (sortBy: LiteraturePaperListSortBy, sortDirection: LiteraturePaperListSortDirection) => void;
  onTitleDisplayModeChange: (mode: TitleDisplayMode) => void;
  onTagChange: (tagId: string | null) => void;
  onImportPdfs: () => void;
  onRefresh: () => void;
  onSelectPaper: (paperId: string) => void;
  onToggleMultiSelectPaper?: (paperId: string) => void;
  onClearMultiSelect?: () => void;
  onBatchFavorite?: (paperIds: string[]) => void;
  onBatchAssignCategory?: (paperIds: string[], categoryId: string) => void;
  onBatchTranslate?: (paperIds: string[]) => void;
  onBatchDelete?: (paperIds: string[]) => void;
  onOpenPaper: (paper: LiteraturePaper) => void;
  onPaperDragStart: (
    event: DragEvent<HTMLDivElement>,
    paper: LiteraturePaper,
  ) => void;
  onPaperReorder: (
    draggedPaperId: string,
    targetPaperId: string,
    placement: 'before' | 'after',
  ) => void;
  onPaperDropOnCategory: (paperId: string, categoryId: string) => void;
  onPaperPointerDragOverCategory: (categoryId: string | null) => void;
  onPaperContextMenu: (
    event: MouseEvent<HTMLDivElement>,
    paper: LiteraturePaper,
  ) => void;
}

interface SortOption {
  value: `${LiteraturePaperListSortBy}:${LiteraturePaperListSortDirection}`;
  labelZh: string;
  labelEn: string;
}

const SORT_OPTIONS: SortOption[] = [
  { value: 'manual:asc', labelZh: '手动排序', labelEn: 'Manual Order' },
  { value: 'importedAt:desc', labelZh: '最近添加', labelEn: 'Recently Added' },
  { value: 'lastReadAt:desc', labelZh: '最近阅读', labelEn: 'Recently Read' },
  { value: 'year:desc', labelZh: '年份 新→旧', labelEn: 'Year New→Old' },
  { value: 'year:asc', labelZh: '年份 旧→新', labelEn: 'Year Old→New' },
  { value: 'title:asc', labelZh: '名称 A-Z', labelEn: 'Title A–Z' },
  { value: 'title:desc', labelZh: '名称 Z-A', labelEn: 'Title Z–A' },
  { value: 'author:asc', labelZh: '作者 A-Z', labelEn: 'Author A–Z' },
  { value: 'updatedAt:desc', labelZh: '最近更新', labelEn: 'Recently Updated' },
];

export default function LiteraturePaperList({
  loading,
  working,
  papers,
  tags,
  userCategories = [],
  selectedTagId,
  paperStatuses,
  showReadingHeatmap = true,
  selectedPaper,
  selectedPaperIds = [],
  searchQuery,
  searchInputRef,
  sortBy,
  sortDirection,
  titleDisplayMode,
  error = '',
  onSearchQueryChange,
  onSortChange,
  onTitleDisplayModeChange,
  onTagChange,
  onImportPdfs,
  onRefresh,
  onSelectPaper,
  onToggleMultiSelectPaper,
  onClearMultiSelect,
  onBatchFavorite,
  onBatchAssignCategory,
  onBatchTranslate,
  onBatchDelete,
  onOpenPaper,
  onPaperDragStart,
  onPaperReorder,
  onPaperDropOnCategory,
  onPaperPointerDragOverCategory,
  onPaperContextMenu,
}: LiteraturePaperListProps) {
  const l = useLocaleText();
  const locale = useAppLocale();
  const rootRef = useRef<HTMLElement | null>(null);
  const tagMenuRef = useRef<HTMLDivElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const batchCatMenuRef = useRef<HTMLDivElement | null>(null);
  const handleWheelCapture = useWheelScrollDelegate({ rootRef });
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [batchCategoryMenuOpen, setBatchCategoryMenuOpen] = useState(false);
  const [dropIndicator, setDropIndicator] = useState<{
    paperId: string;
    placement: 'before' | 'after';
  } | null>(null);
  const [draggingPaperId, setDraggingPaperId] = useState<string | null>(null);
  const sortDragRef = useRef<{
    paperId: string;
    paperTitle: string;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const categoryDragRef = useRef<{
    paperId: string;
    paperTitle: string;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const [sortDraggingPaperId, setSortDraggingPaperId] = useState<string | null>(null);
  const [categoryDraggingPaperId, setCategoryDraggingPaperId] = useState<string | null>(null);
  const [dragGhost, setDragGhost] = useState<{
    paperTitle: string;
    x: number;
    y: number;
    mode: 'sort' | 'category';
    targetCategoryName: string | null;
  } | null>(null);
  const [suppressClickPaperId, setSuppressClickPaperId] = useState<string | null>(null);
  const [heatmapRevision, setHeatmapRevision] = useState(0);

  useEffect(() => {
    if (!dragGhost) {
      return undefined;
    }

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'grabbing';
    document.body.style.userSelect = 'none';

    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
    };
  }, [dragGhost]);

  const manualSortingEnabled = sortBy === 'manual' && !selectedTagId;
  const sortValue = `${sortBy}:${sortDirection}`;
  const selectedIdSet = useMemo(() => new Set(selectedPaperIds), [selectedPaperIds]);
  const multiSelectActive = selectedPaperIds.length > 0;
  const currentTag = useMemo(
    () => tags.find((tag) => tag.id === selectedTagId) ?? null,
    [selectedTagId, tags],
  );
  const currentSortLabel = useMemo(() => {
    const found = SORT_OPTIONS.find((opt) => opt.value === sortValue) ?? SORT_OPTIONS[0];
    return locale === 'en-US' ? found.labelEn : found.labelZh;
  }, [locale, sortValue]);

  useEffect(() => {
    if (!tagMenuOpen && !sortMenuOpen && !batchCategoryMenuOpen) {
      return undefined;
    }

    const handlePointerDown = (event: globalThis.MouseEvent) => {
      const target = event.target as Node;
      if (tagMenuOpen && tagMenuRef.current && !tagMenuRef.current.contains(target)) {
        setTagMenuOpen(false);
      }
      if (sortMenuOpen && sortMenuRef.current && !sortMenuRef.current.contains(target)) {
        setSortMenuOpen(false);
      }
      if (batchCategoryMenuOpen && batchCatMenuRef.current && !batchCatMenuRef.current.contains(target)) {
        setBatchCategoryMenuOpen(false);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTagMenuOpen(false);
        setSortMenuOpen(false);
        setBatchCategoryMenuOpen(false);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [batchCategoryMenuOpen, sortMenuOpen, tagMenuOpen]);

  const heatmapsByPaperId = useMemo(() => {
    if (!showReadingHeatmap || papers.length === 0) {
      return {} as Record<string, PdfReadingHeatmap | null>;
    }

    const historyMap = loadPaperHistoryMap();
    const nextHeatmaps: Record<string, PdfReadingHeatmap | null> = {};

    for (const paper of papers) {
      const history = historyMap[`native-library:${paper.id}`];
      const latestHeatmap = Object.values(history?.pdfReadingHeatmaps ?? {})
        .filter((heatmap) => heatmap.totalMs > 0)
        .sort((left, right) => right.updatedAt - left.updatedAt)[0] ?? null;

      nextHeatmaps[paper.id] = latestHeatmap;
    }

    return nextHeatmaps;
  }, [heatmapRevision, papers, showReadingHeatmap]);

  useEffect(() => {
    if (!showReadingHeatmap) {
      return undefined;
    }

    const handleHeatmapUpdated = () => {
      setHeatmapRevision((current) => current + 1);
    };

    window.addEventListener(PAPER_READING_HEATMAP_UPDATED_EVENT, handleHeatmapUpdated);
    return () => {
      window.removeEventListener(PAPER_READING_HEATMAP_UPDATED_EVENT, handleHeatmapUpdated);
    };
  }, [showReadingHeatmap]);

  const findPointerDropTarget = (
    clientX: number,
    clientY: number,
  ): { paperId: string; placement: 'before' | 'after' } | null => {
    const element = document.elementFromPoint(clientX, clientY);
    const row = element?.closest<HTMLElement>('[data-paper-row-id]');
    const paperId = row?.dataset.paperRowId;

    if (!row || !paperId) {
      return null;
    }

    const rect = row.getBoundingClientRect();
    const placement: 'before' | 'after' =
      clientY < rect.top + rect.height / 2 ? 'before' : 'after';

    return { paperId, placement };
  };

  const findCategoryDropTarget = (
    clientX: number,
    clientY: number,
  ): { id: string; name: string | null } | null => {
    const element = document.elementFromPoint(clientX, clientY);
    const target = element?.closest<HTMLElement>('[data-paperquay-category-drop-id]');
    const id = target?.dataset.paperquayCategoryDropId;

    return id ? { id, name: target?.dataset.paperquayCategoryName ?? null } : null;
  };

  const handlePaperDragOver = (
    event: DragEvent<HTMLDivElement>,
    paper: LiteraturePaper,
  ) => {
    const draggedPaperId =
      draggingPaperId || event.dataTransfer.getData('application/x-paperquay-paper-id');

    if (!draggedPaperId || draggedPaperId === paper.id) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';

    const rect = event.currentTarget.getBoundingClientRect();
    const placement = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    setDropIndicator({ paperId: paper.id, placement });
  };

  const handlePaperDrop = (
    event: DragEvent<HTMLDivElement>,
    paper: LiteraturePaper,
  ) => {
    const draggedPaperId =
      draggingPaperId || event.dataTransfer.getData('application/x-paperquay-paper-id');

    setDropIndicator(null);
    setDraggingPaperId(null);

    if (!draggedPaperId || draggedPaperId === paper.id) {
      return;
    }

    event.preventDefault();

    const rect = event.currentTarget.getBoundingClientRect();
    const placement = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    onPaperReorder(draggedPaperId, paper.id, placement);
  };

  const resetSortDrag = () => {
    sortDragRef.current = null;
    setDropIndicator(null);
    setSortDraggingPaperId(null);
    setDragGhost(null);
    onPaperPointerDragOverCategory(null);
  };

  const resetCategoryDrag = () => {
    categoryDragRef.current = null;
    setCategoryDraggingPaperId(null);
    setDragGhost(null);
    onPaperPointerDragOverCategory(null);
  };

  const handleSortPointerDown = (
    event: PointerEvent<HTMLElement>,
    paper: LiteraturePaper,
  ) => {
    if (!manualSortingEnabled || event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    sortDragRef.current = {
      paperId: paper.id,
      paperTitle:
        titleDisplayMode === 'translated' && paper.translatedTitle?.trim()
          ? paper.translatedTitle.trim()
          : paper.title,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
    };
  };

  const handleSortPointerMove = (event: PointerEvent<HTMLElement>) => {
    const dragState = sortDragRef.current;

    if (!dragState) {
      return;
    }

    const distance = Math.hypot(
      event.clientX - dragState.startX,
      event.clientY - dragState.startY,
    );

    if (!dragState.active && distance < 4) {
      return;
    }

    event.preventDefault();
    dragState.active = true;
    setSortDraggingPaperId(dragState.paperId);
    const categoryTarget = findCategoryDropTarget(event.clientX, event.clientY);
    onPaperPointerDragOverCategory(categoryTarget?.id ?? null);
    setDragGhost({
      paperTitle: dragState.paperTitle,
      x: event.clientX,
      y: event.clientY,
      mode: categoryTarget ? 'category' : 'sort',
      targetCategoryName: categoryTarget?.name ?? null,
    });
    const target = categoryTarget ? null : findPointerDropTarget(event.clientX, event.clientY);

    if (!target || target.paperId === dragState.paperId) {
      setDropIndicator(null);
      return;
    }

    setDropIndicator(target);
  };

  const handleSortPointerUp = (event: PointerEvent<HTMLElement>) => {
    const dragState = sortDragRef.current;

    if (!dragState) {
      return;
    }

    event.currentTarget.releasePointerCapture(event.pointerId);
    const categoryTarget = findCategoryDropTarget(event.clientX, event.clientY);
    const target = categoryTarget ? null : findPointerDropTarget(event.clientX, event.clientY);

    if (dragState.active && categoryTarget) {
      onPaperDropOnCategory(dragState.paperId, categoryTarget.id);
    } else if (dragState.active && target && target.paperId !== dragState.paperId) {
      onPaperReorder(dragState.paperId, target.paperId, target.placement);
    }

    resetSortDrag();
  };

  const handleCategoryPointerDown = (
    event: PointerEvent<HTMLDivElement>,
    paper: LiteraturePaper,
  ) => {
    if (event.button !== 0) {
      return;
    }

    const targetEl = event.target as HTMLElement;
    if (targetEl.closest('[data-paper-sort-handle]') || targetEl.closest('button')) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    categoryDragRef.current = {
      paperId: paper.id,
      paperTitle:
        titleDisplayMode === 'translated' && paper.translatedTitle?.trim()
          ? paper.translatedTitle.trim()
          : paper.title,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
    };
  };

  const handleCategoryPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const dragState = categoryDragRef.current;

    if (!dragState) {
      return;
    }

    const distance = Math.hypot(
      event.clientX - dragState.startX,
      event.clientY - dragState.startY,
    );

    if (!dragState.active && distance < 6) {
      return;
    }

    event.preventDefault();
    dragState.active = true;
    setCategoryDraggingPaperId(dragState.paperId);
    const categoryTarget = findCategoryDropTarget(event.clientX, event.clientY);
    onPaperPointerDragOverCategory(categoryTarget?.id ?? null);
    setDragGhost({
      paperTitle: dragState.paperTitle,
      x: event.clientX,
      y: event.clientY,
      mode: 'category',
      targetCategoryName: categoryTarget?.name ?? null,
    });
  };

  const handleCategoryPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const dragState = categoryDragRef.current;

    if (!dragState) {
      return;
    }

    event.currentTarget.releasePointerCapture(event.pointerId);
    const categoryTarget = findCategoryDropTarget(event.clientX, event.clientY);

    if (dragState.active) {
      event.preventDefault();
      setSuppressClickPaperId(dragState.paperId);
      window.setTimeout(() => setSuppressClickPaperId(null), 0);

      if (categoryTarget) {
        onPaperDropOnCategory(dragState.paperId, categoryTarget.id);
      }
    }

    resetCategoryDrag();
  };

  const handleRowKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    paper: LiteraturePaper,
  ) => {
    if (event.key === 'Enter') {
      onOpenPaper(paper);
      return;
    }

    if (event.key === ' ') {
      event.preventDefault();
      onSelectPaper(paper.id);
    }
  };

  const titleSegments: Array<{ id: TitleDisplayMode; label: string }> = [
    { id: 'original', label: l('原标题', 'Original') },
    { id: 'bilingual', label: l('双语', 'Bilingual') },
    { id: 'translated', label: l('译文', 'Translated') },
  ];
  const activeSegmentIndex = Math.max(
    0,
    titleSegments.findIndex((seg) => seg.id === titleDisplayMode),
  );

  return (
    <section
      ref={rootRef}
      onWheelCapture={handleWheelCapture}
      className="pq-floating-canvas pq-paper-list-container relative flex h-full min-h-0 flex-col overflow-hidden"
    >
      <header className="shrink-0 px-3.5 pb-2 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[160px] flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--pq-text-faint)]"
              strokeWidth={1.9}
            />
            <input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              placeholder={l('搜索标题、作者、期刊...', 'Search title, author, journal...')}
              className="h-9 w-full rounded-full bg-[var(--pq-surface-2)] pl-9 pr-9 text-[12.5px] text-[var(--pq-text)] outline-none transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] placeholder:text-[var(--pq-text-faint)] focus:bg-[var(--pq-surface-1)] focus:shadow-[0_0_0_3px_var(--pq-focus-ring)]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                className="pq-icon-button absolute right-2 top-1/2 h-5 w-5 -translate-y-1/2"
                aria-label={l('清空搜索', 'Clear search')}
              >
                <X className="h-3 w-3" strokeWidth={2.2} />
              </button>
            ) : (
              <span className="pointer-events-none absolute right-2.5 top-1/2 inline-flex h-5 min-w-5 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--pq-surface-1)] px-1.5 text-[10px] font-medium text-[var(--pq-text-faint)] shadow-[var(--pq-shadow-sm)]">
                /
              </span>
            )}
          </div>

          <div
            role="radiogroup"
            aria-label={l('标题显示模式', 'Title display mode')}
            className="relative grid h-9 shrink-0 grid-cols-3 items-center rounded-full bg-[var(--pq-surface-2)] p-[3px]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[3px] left-[3px] top-[3px] rounded-full bg-[var(--pq-surface-1)] shadow-[var(--pq-shadow-sm)] transition-transform duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]"
              style={{
                width: 'calc((100% - 6px) / 3)',
                transform: `translateX(${activeSegmentIndex * 100}%)`,
              }}
            />
            {titleSegments.map((segment) => {
              const active = titleDisplayMode === segment.id;
              return (
                <button
                  key={segment.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onTitleDisplayModeChange(segment.id)}
                  className={clsx(
                    'relative z-10 h-full rounded-full px-2.5 text-[11.5px] font-medium transition-colors duration-[180ms]',
                    active
                      ? 'text-[var(--pq-text)]'
                      : 'text-[var(--pq-text-muted)] hover:text-[var(--pq-text)]',
                  )}
                >
                  {segment.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            {tags.length > 0 ? (
              <div ref={tagMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setTagMenuOpen((open) => !open);
                    setSortMenuOpen(false);
                  }}
                  className={clsx(
                    'inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-all duration-[180ms]',
                    currentTag
                      ? 'bg-[var(--pq-accent-soft)] text-[var(--pq-accent)]'
                      : 'text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                  )}
                >
                  <Tag className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                  <span className="max-w-[84px] truncate">
                    {currentTag ? currentTag.name : l('标签', 'Tag')}
                  </span>
                  <ChevronDown className="h-3 w-3 opacity-70" strokeWidth={2} />
                </button>
                {tagMenuOpen ? (
                  <div className="pq-acrylic pq-model-menu absolute right-0 top-[calc(100%+6px)] z-40 max-h-64 w-44 overflow-y-auto p-1.5 shadow-[var(--pq-shadow-float)]">
                    <button
                      type="button"
                      onClick={() => {
                        onTagChange(null);
                        setTagMenuOpen(false);
                      }}
                      className={clsx(
                        'flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-[12px] transition',
                        !selectedTagId
                          ? 'bg-[var(--pq-accent-soft)] font-medium text-[var(--pq-accent)]'
                          : 'text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                      )}
                    >
                      <span>{l('全部标签', 'All Tags')}</span>
                      {!selectedTagId ? <Check className="h-3.5 w-3.5" strokeWidth={2.2} /> : null}
                    </button>
                    {tags.map((tag) => {
                      const active = selectedTagId === tag.id;
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => {
                            onTagChange(tag.id);
                            setTagMenuOpen(false);
                          }}
                          className={clsx(
                            'flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-[12px] transition',
                            active
                              ? 'bg-[var(--pq-accent-soft)] font-medium text-[var(--pq-accent)]'
                              : 'text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                          )}
                        >
                          <span className="truncate">#{tag.name}</span>
                          {active ? <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} /> : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div ref={sortMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setSortMenuOpen((open) => !open);
                  setTagMenuOpen(false);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--pq-text-muted)] transition-all duration-[180ms] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]"
                title={l('排序方式', 'Sort by')}
              >
                <ArrowUpDown className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                <span className="hidden max-w-[84px] truncate sm:inline">{currentSortLabel}</span>
                <ChevronDown className="h-3 w-3 opacity-70" strokeWidth={2} />
              </button>
              {sortMenuOpen ? (
                <div className="pq-acrylic pq-model-menu absolute right-0 top-[calc(100%+6px)] z-40 w-44 p-1.5 shadow-[var(--pq-shadow-float)]">
                  {SORT_OPTIONS.map((option) => {
                    const active = option.value === sortValue;
                    const label = locale === 'en-US' ? option.labelEn : option.labelZh;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          const [nextBy, nextDir] = option.value.split(':') as [
                            LiteraturePaperListSortBy,
                            LiteraturePaperListSortDirection,
                          ];
                          onSortChange(nextBy, nextDir);
                          setSortMenuOpen(false);
                        }}
                        className={clsx(
                          'flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-[12px] transition',
                          active
                            ? 'bg-[var(--pq-accent-soft)] font-medium text-[var(--pq-accent)]'
                            : 'text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                        )}
                      >
                        <span className="truncate">{label}</span>
                        {active ? <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} /> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={working}
              className="pq-icon-button h-8 w-8 shrink-0"
              title={l('刷新文库', 'Refresh Library')}
              aria-label={l('刷新文库', 'Refresh Library')}
            >
              <RefreshCw className={clsx('h-3.5 w-3.5', working && 'animate-spin')} strokeWidth={1.9} />
            </button>

            <button
              type="button"
              onClick={onImportPdfs}
              disabled={working}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[var(--pq-accent-soft)] px-3 text-[12px] font-semibold text-[var(--pq-accent)] transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] hover:bg-[var(--pq-accent-bg-hover)] disabled:opacity-50"
              title={l('导入 PDF', 'Import PDF')}
            >
              <FilePlus2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span className="pq-paper-toolbar-label">{l('导入 PDF', 'Import')}</span>
            </button>
          </div>
        </div>

        {error ? (
          <div className="mt-2 flex items-center gap-2 rounded-full bg-[var(--pq-error-bg)] px-3 py-1 text-[11.5px] text-[var(--pq-error)]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--pq-error)]" />
            <span className="truncate">{error}</span>
          </div>
        ) : null}
      </header>

      <div
        data-wheel-scroll-target
        className="h-0 min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2.5 pb-16 pt-1"
      >
        {loading ? (
          <div className="space-y-2 p-1">
            <div className="h-20 animate-pulse rounded-[12px] bg-[var(--pq-surface-2)]" />
            <div className="h-20 animate-pulse rounded-[12px] bg-[var(--pq-surface-2)]" />
            <div className="h-20 animate-pulse rounded-[12px] bg-[var(--pq-surface-2)]" />
          </div>
        ) : papers.length === 0 ? (
          <div className="flex h-full min-h-[340px] flex-col items-center justify-center px-6 py-10 text-center">
            <div className="flex max-w-sm flex-col items-center rounded-[14px] bg-[var(--pq-surface-2)] px-7 py-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--pq-accent-soft)] text-[var(--pq-accent)]">
                <BookOpenText className="h-6 w-6" strokeWidth={1.8} />
              </div>
              <h2 className="mt-4 text-[15px] font-semibold tracking-tight text-[var(--pq-text)]">
                {l('开始构建你的学术文库', 'Build Your Research Library')}
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-6 text-[var(--pq-text-muted)]">
                {l(
                  '拖拽 PDF 到窗口，或点击下方按钮导入文献。自动提取元数据，支持 MinerU 解析、双语对照与 AI 概览。',
                  'Drop PDFs anywhere here or import below for metadata extraction, MinerU parsing, translation, and AI overviews.',
                )}
              </p>
              <button
                type="button"
                onClick={onImportPdfs}
                disabled={working}
                className="pq-hero-cta mt-5 px-5 text-[13px]"
              >
                <FilePlus2 className="h-4 w-4" strokeWidth={2} />
                {l('导入 PDF 文献', 'Import PDF Papers')}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            {papers.map((paper) => {
              const active = selectedPaper?.id === paper.id;
              const checked = selectedIdSet.has(paper.id);
              const showBeforeIndicator =
                dropIndicator?.paperId === paper.id && dropIndicator.placement === 'before';
              const showAfterIndicator =
                dropIndicator?.paperId === paper.id && dropIndicator.placement === 'after';
              const status = paperStatuses[paper.id];
              const mineruParsed = status?.mineruParsed ?? false;
              const hasTranslatedTitle = Boolean(paper.translatedTitle?.trim());
              const overviewGenerated =
                status?.overviewGenerated ?? Boolean(paper.aiSummary?.trim());
              const readingMs = heatmapsByPaperId[paper.id]?.totalMs ?? 0;

              const primaryTitle =
                titleDisplayMode === 'translated' && hasTranslatedTitle
                  ? paper.translatedTitle!.trim()
                  : paper.title;
              const secondaryTitle =
                titleDisplayMode === 'bilingual' && hasTranslatedTitle
                  ? paper.translatedTitle!.trim()
                  : null;
              const metaParts = [
                paperAuthors(paper, locale),
                paper.publication?.trim() || null,
                paper.year?.trim() || null,
              ].filter(Boolean);

              return (
                <div key={paper.id} className="relative">
                  {showBeforeIndicator ? (
                    <div className="pointer-events-none absolute -top-1 left-2.5 right-2.5 z-20 flex items-center">
                      <span className="h-2 w-2 rounded-full bg-[var(--pq-accent)] shadow-[0_0_0_2px_var(--pq-surface-1)]" />
                      <span className="h-[2.5px] flex-1 rounded-full bg-[var(--pq-accent)]" />
                    </div>
                  ) : null}
                  <div
                    role="button"
                    tabIndex={0}
                    data-paper-row-id={paper.id}
                    draggable={false}
                    onPointerDown={(event) => handleCategoryPointerDown(event, paper)}
                    onPointerMove={handleCategoryPointerMove}
                    onPointerUp={handleCategoryPointerUp}
                    onPointerCancel={resetCategoryDrag}
                    onDragStart={(event) => {
                      setDraggingPaperId(paper.id);
                      onPaperDragStart(event, paper);
                    }}
                    onDragOver={(event) => handlePaperDragOver(event, paper)}
                    onDragLeave={() => setDropIndicator(null)}
                    onDragEnd={() => {
                      setDropIndicator(null);
                      setDraggingPaperId(null);
                    }}
                    onDrop={(event) => handlePaperDrop(event, paper)}
                    onContextMenu={(event) => onPaperContextMenu(event, paper)}
                    onClick={(event) => {
                      if (suppressClickPaperId === paper.id) {
                        return;
                      }
                      if ((event.ctrlKey || event.metaKey) && onToggleMultiSelectPaper) {
                        onToggleMultiSelectPaper(paper.id);
                        return;
                      }
                      onSelectPaper(paper.id);
                    }}
                    onDoubleClick={() => onOpenPaper(paper)}
                    onKeyDown={(event) => handleRowKeyDown(event, paper)}
                    className={clsx(
                      'pq-paper-row group relative flex w-full items-start justify-between gap-3 px-3.5 py-3 text-left',
                      active
                        ? 'bg-[var(--pq-accent-soft)]'
                        : checked
                          ? 'bg-[var(--pq-accent-soft)]/60'
                          : dropIndicator?.paperId === paper.id
                            ? 'bg-[var(--pq-accent-soft)]'
                            : 'bg-transparent hover:bg-[var(--pq-hover)]',
                      (sortDraggingPaperId === paper.id || categoryDraggingPaperId === paper.id) && 'opacity-60',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      {onToggleMultiSelectPaper ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onToggleMultiSelectPaper(paper.id);
                          }}
                          aria-label={l('选择文献', 'Select paper')}
                          aria-pressed={checked}
                          className={clsx(
                            'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-all duration-[180ms]',
                            checked
                              ? 'border-[var(--pq-accent)] bg-[var(--pq-accent)] text-white opacity-100'
                              : multiSelectActive
                                ? 'border-[var(--pq-border-strong)] bg-[var(--pq-surface-1)] opacity-100 hover:border-[var(--pq-accent)]'
                                : 'border-[var(--pq-border-strong)] bg-[var(--pq-surface-1)] opacity-0 group-hover:opacity-100 hover:border-[var(--pq-accent)]',
                          )}
                        >
                          {checked ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                        </button>
                      ) : null}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-1.5">
                          {paper.isFavorite ? (
                            <Star
                              className="mt-[3px] h-3.5 w-3.5 shrink-0 text-amber-500"
                              fill="currentColor"
                              strokeWidth={1.8}
                            />
                          ) : null}
                          <div className="line-clamp-2 text-[13.5px] font-semibold leading-[1.42] text-[var(--pq-text)]">
                            {primaryTitle}
                          </div>
                        </div>
                        {secondaryTitle ? (
                          <div className="mt-0.5 line-clamp-1 text-[12px] leading-[1.4] text-[var(--pq-text-muted)]">
                            {secondaryTitle}
                          </div>
                        ) : null}
                        <div className="mt-1 line-clamp-1 text-[12px] leading-5 text-[var(--pq-text-faint)]">
                          {metaParts.join(' · ')}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5 pl-1">
                      <div className="flex items-center gap-1.5">
                        {readingMs > 0 ? (
                          <span className="text-[11.5px] font-medium tabular-nums text-[var(--pq-text-muted)]">
                            {formatReadingDuration(readingMs)}
                          </span>
                        ) : (
                          <span className="text-[11px] tabular-nums text-[var(--pq-text-faint)]">
                            {paper.year ?? ''}
                          </span>
                        )}
                        {manualSortingEnabled ? (
                          <span
                            data-paper-sort-handle
                            draggable={false}
                            title={l('拖拽排序', 'Drag to reorder')}
                            onPointerDown={(event) => handleSortPointerDown(event, paper)}
                            onPointerMove={handleSortPointerMove}
                            onPointerUp={handleSortPointerUp}
                            onPointerCancel={resetSortDrag}
                            className="flex h-5 w-4 cursor-grab items-center justify-center rounded text-[var(--pq-text-faint)] opacity-0 transition group-hover:opacity-100 hover:text-[var(--pq-accent)] active:cursor-grabbing"
                          >
                            <GripVertical className="h-3.5 w-3.5" strokeWidth={1.9} />
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        <span
                          title={
                            status?.checkingMineru
                              ? l('MinerU 检测中', 'Checking MinerU')
                              : mineruParsed
                                ? l('MinerU 已解析', 'MinerU Parsed')
                                : l('MinerU 未解析', 'MinerU Not Parsed')
                          }
                          className={clsx(
                            'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tracking-tight',
                            mineruParsed
                              ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300'
                              : 'bg-[var(--pq-surface-2)] text-[var(--pq-text-faint)] opacity-55',
                          )}
                        >
                          M
                        </span>
                        <span
                          title={
                            hasTranslatedTitle
                              ? l('已翻译', 'Translated')
                              : l('未翻译', 'Not Translated')
                          }
                          className={clsx(
                            'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold',
                            hasTranslatedTitle
                              ? 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300'
                              : 'bg-[var(--pq-surface-2)] text-[var(--pq-text-faint)] opacity-55',
                          )}
                        >
                          译
                        </span>
                        <span
                          title={
                            overviewGenerated
                              ? l('AI 概览已生成', 'AI Overview Ready')
                              : l('AI 概览未生成', 'No AI Overview')
                          }
                          className={clsx(
                            'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold',
                            overviewGenerated
                              ? 'bg-violet-500/15 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300'
                              : 'bg-[var(--pq-surface-2)] text-[var(--pq-text-faint)] opacity-55',
                          )}
                        >
                          <Sparkles className="h-2.5 w-2.5" strokeWidth={2.2} />
                        </span>
                      </div>
                    </div>
                  </div>
                  {showAfterIndicator ? (
                    <div className="pointer-events-none absolute -bottom-1 left-2.5 right-2.5 z-20 flex items-center">
                      <span className="h-2 w-2 rounded-full bg-[var(--pq-accent)] shadow-[0_0_0_2px_var(--pq-surface-1)]" />
                      <span className="h-[2.5px] flex-1 rounded-full bg-[var(--pq-accent)]" />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {multiSelectActive ? (
        <div className="pointer-events-none absolute bottom-3 left-0 right-0 z-30 flex justify-center px-3">
          <div className="pq-acrylic pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-full px-3 py-1.5 shadow-[var(--pq-shadow-float)]">
            <span className="px-2 text-[12px] font-semibold tabular-nums text-[var(--pq-text)]">
              {l(`已选 ${selectedPaperIds.length} 篇`, `${selectedPaperIds.length} selected`)}
            </span>

            {onBatchFavorite ? (
              <button
                type="button"
                onClick={() => onBatchFavorite(selectedPaperIds)}
                className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--pq-text-muted)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]"
              >
                <Star className="h-3.5 w-3.5 text-amber-500" strokeWidth={1.9} />
                {l('收藏', 'Favorite')}
              </button>
            ) : null}

            {onBatchAssignCategory && userCategories.length > 0 ? (
              <div ref={batchCatMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setBatchCategoryMenuOpen((open) => !open)}
                  className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--pq-text-muted)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]"
                >
                  <FolderInput className="h-3.5 w-3.5" strokeWidth={1.9} />
                  {l('归类', 'Move')}
                </button>
                {batchCategoryMenuOpen ? (
                  <div className="pq-acrylic pq-model-menu absolute bottom-[calc(100%+8px)] left-0 z-50 max-h-56 w-44 overflow-y-auto p-1.5 shadow-[var(--pq-shadow-float)]">
                    {userCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          onBatchAssignCategory(selectedPaperIds, cat.id);
                          setBatchCategoryMenuOpen(false);
                        }}
                        className="flex w-full items-center truncate rounded-[10px] px-2.5 py-1.5 text-left text-[12px] text-[var(--pq-text-muted)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]"
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {onBatchTranslate ? (
              <button
                type="button"
                onClick={() => onBatchTranslate(selectedPaperIds)}
                className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--pq-text-muted)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]"
              >
                <Languages className="h-3.5 w-3.5" strokeWidth={1.9} />
                {l('翻译', 'Translate')}
              </button>
            ) : null}

            {onBatchDelete ? (
              <button
                type="button"
                onClick={() => onBatchDelete(selectedPaperIds)}
                className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--pq-danger)] transition hover:bg-[var(--pq-error-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} />
                {l('删除', 'Delete')}
              </button>
            ) : null}

            {onClearMultiSelect ? (
              <button
                type="button"
                onClick={onClearMultiSelect}
                className="pq-icon-button h-7 w-7"
                title={l('取消选择', 'Clear selection')}
                aria-label={l('取消选择', 'Clear selection')}
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {dragGhost ? createPortal(
        <div
          className="pq-acrylic pointer-events-none fixed z-[10050] flex max-w-[280px] items-center gap-2.5 rounded-[12px] px-3 py-2 shadow-[var(--pq-shadow-dialog)] ring-1 ring-[var(--pq-accent-border-strong)]"
          style={{
            left: Math.min(dragGhost.x + 14, window.innerWidth - 296),
            top: Math.min(dragGhost.y + 14, window.innerHeight - 64),
          }}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[var(--pq-accent-soft)] text-[var(--pq-accent)]">
            {dragGhost.targetCategoryName ? (
              <FolderInput className="h-4 w-4" strokeWidth={2} />
            ) : (
              <FileText className="h-4 w-4" strokeWidth={2} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-semibold text-[var(--pq-text)]">
              {dragGhost.paperTitle}
            </div>
            <div className="mt-0.5 truncate text-[11px] font-medium text-[var(--pq-accent)]">
              {dragGhost.targetCategoryName
                ? l(`松开归入「${dragGhost.targetCategoryName}」`, `Drop into "${dragGhost.targetCategoryName}"`)
                : dragGhost.mode === 'sort'
                  ? l('拖动调整排序位置', 'Drag to reorder')
                  : l('拖到左侧分类以归类', 'Drop on a category to file')}
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </section>
  );
}
