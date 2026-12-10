import { BookOpenCheck, Bot, FileText, GitBranch, Library, NotebookText, X } from 'lucide-react';
import type { DragEvent, MouseEvent } from 'react';
import { useLocaleText } from '../../i18n/uiLanguage';
import type { AppTab } from '../../stores/useTabsStore';
import { cn } from '../../utils/cn';

export type TabDropPosition = 'before' | 'after';

interface TabItemProps {
  tab: AppTab;
  active: boolean;
  dragging: boolean;
  dropPosition: TabDropPosition | null;
  onSelect: (tabId: string) => void;
  onClose: (tabId: string) => void;
  onDragStart: (event: DragEvent<HTMLDivElement>, tabId: string) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>, tabId: string) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>, tabId: string) => void;
  onDrop: (event: DragEvent<HTMLDivElement>, tabId: string) => void;
  onDragEnd: () => void;
  onContextMenu: (event: MouseEvent<HTMLDivElement>, tab: AppTab) => void;
}

function TabItem({
  tab,
  active,
  dragging,
  dropPosition,
  onSelect,
  onClose,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onContextMenu,
}: TabItemProps) {
  const l = useLocaleText();
  const Icon =
    tab.type === 'library'
      ? Library
      : tab.type === 'agent'
        ? Bot
        : tab.type === 'review'
          ? BookOpenCheck
          : tab.type === 'graph'
            ? GitBranch
            : tab.type === 'notes' || tab.type === 'note'
              ? NotebookText
              : FileText;
  const closable = tab.type !== 'library';
  const isHomeTab = tab.type === 'library';

  const handleClose = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onClose(tab.id);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      onClick={() => onSelect(tab.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(tab.id);
        }
      }}
      onDragStart={(event) => onDragStart(event, tab.id)}
      onDragOver={(event) => onDragOver(event, tab.id)}
      onDragLeave={(event) => onDragLeave(event, tab.id)}
      onDrop={(event) => onDrop(event, tab.id)}
      onDragEnd={onDragEnd}
      onContextMenu={(event) => onContextMenu(event, tab)}
      title={tab.title}
      className={cn(
        'group relative flex h-[30px] min-w-0 shrink-0 cursor-default items-center gap-1.5 rounded-full px-3 text-[12.5px] transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]',
        isHomeTab
          ? 'w-auto max-w-[144px]'
          : 'w-auto max-w-[188px]',
        dragging ? 'opacity-45' : '',
        active
          ? 'bg-[var(--pq-surface-1)] font-semibold text-[var(--pq-text)] shadow-[var(--pq-shadow-sm)]'
          : 'bg-transparent text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
      )}
    >
      {dropPosition === 'before' ? (
        <span className="pointer-events-none absolute -left-0.5 bottom-1.5 top-1.5 w-0.5 rounded-full bg-[var(--pq-accent)]" />
      ) : null}
      {dropPosition === 'after' ? (
        <span className="pointer-events-none absolute -right-0.5 bottom-1.5 top-1.5 w-0.5 rounded-full bg-[var(--pq-accent)]" />
      ) : null}
      <span
        className={cn(
          'inline-flex h-4 w-4 shrink-0 items-center justify-center',
          active ? 'text-[var(--pq-accent)]' : 'text-[var(--pq-text-faint)] group-hover:text-[var(--pq-text-muted)]',
        )}
      >
        <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1 truncate text-left">{tab.title}</span>
      {tab.type === 'note' && tab.externalUpdate ? (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--pq-accent)]"
          title={l('此笔记有外部更新', 'This note has external updates')}
          aria-label={l('此笔记有外部更新', 'This note has external updates')}
        />
      ) : null}
      {closable ? (
        <button
          type="button"
          draggable={false}
          onClick={handleClose}
          className={cn(
            'inline-flex h-5 w-5 shrink-0 cursor-default items-center justify-center rounded text-[var(--pq-text-faint)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
            active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
          )}
          aria-label={l(`关闭 ${tab.title}`, `Close ${tab.title}`)}
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      ) : null}
    </div>
  );
}

export default TabItem;
