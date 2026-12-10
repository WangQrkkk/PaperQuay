import { useState } from 'react';
import { BookOpenText, FileJson, FileText, Info, PanelRightClose } from 'lucide-react';
import { useLocaleText } from '../../i18n/uiLanguage';
import type { SelectedExcerpt, ZoteroRelatedNote } from '../../types/reader';
import { cn } from '../../utils/cn';
import {
  HintPanel,
  MarkdownPreview,
  SectionCard,
  SelectionPanel,
  StatusBadge,
} from './assistantSidebarPrimitives';

export interface MetadataPanelProps {
  documentTitle?: string;
  documentMeta?: string;
  documentSource?: string;
  documentPdfName?: string;
  documentJsonName?: string;
  blockCount?: number;
  translatedCount?: number;
  statusMessage?: string;
  hasBlocks: boolean;
  aiConfigured: boolean;
  onCollapse?: () => void;
}

function MetadataPanel({
  documentTitle,
  documentMeta,
  documentSource,
  documentPdfName,
  documentJsonName,
  blockCount,
  translatedCount,
  statusMessage,
  hasBlocks,
  aiConfigured,
  onCollapse,
}: MetadataPanelProps) {
  const l = useLocaleText();

  return (
    <SectionCard
      title={l('论文信息', 'Paper Info')}
      description={
        documentSource ||
        l(
          '当前论文的基础信息与处理状态。',
          'Basic paper information and processing status.',
        )
      }
      icon={<Info className="h-4 w-4" strokeWidth={1.8} />}
      contentClassName="space-y-3"
      actions={
        onCollapse ? (
          <button
            type="button"
            onClick={onCollapse}
            className="pq-icon-button h-8 w-8"
            title={l('收起侧边栏', 'Collapse sidebar')}
            aria-label={l('收起侧边栏', 'Collapse sidebar')}
          >
            <PanelRightClose className="h-4 w-4" strokeWidth={1.8} />
          </button>
        ) : null
      }
    >
      <div className="space-y-1">
        <div className="text-base font-semibold text-[var(--pq-text)]">
          {documentTitle || l('未命名论文', 'Untitled Paper')}
        </div>
        {documentMeta ? <div className="text-sm text-[var(--pq-text-muted)]">{documentMeta}</div> : null}
      </div>
      <div className="grid gap-1.5 rounded-[var(--pq-radius-sm)] border border-[var(--pq-border)] bg-[var(--pq-surface-2)]/60 p-3 text-xs leading-5 text-[var(--pq-text-secondary)]">
        <div className="break-words">
          {l('PDF：', 'PDF: ')}
          {documentPdfName || l('未加载', 'Not loaded')}
        </div>
        <div className="break-words">
          {l('JSON：', 'JSON: ')}
          {documentJsonName || l('未加载', 'Not loaded')}
        </div>
        <div>{l(`块数量：${blockCount ?? 0}`, `Blocks: ${blockCount ?? 0}`)}</div>
        <div>{l(`已翻译块：${translatedCount ?? 0}`, `Translated Blocks: ${translatedCount ?? 0}`)}</div>
      </div>
      <div className="flex flex-wrap gap-2">
        <StatusBadge tone={hasBlocks ? 'success' : 'neutral'}>
          {hasBlocks ? l('已加载块数据', 'Blocks Loaded') : l('未加载块数据', 'No Block Data')}
        </StatusBadge>
        <StatusBadge tone={aiConfigured ? 'success' : 'neutral'}>
          {aiConfigured ? l('AI 已配置', 'AI Ready') : l('AI 未配置', 'AI Not Configured')}
        </StatusBadge>
      </div>
      {statusMessage ? (
        <div className="rounded-[var(--pq-radius-sm)] border border-[var(--pq-border)] bg-[var(--pq-surface-2)] px-3 py-2 text-xs text-[var(--pq-text-muted)]">
          {statusMessage}
        </div>
      ) : null}
    </SectionCard>
  );
}

export interface TranslateDrawerContentProps {
  selectedExcerpt: SelectedExcerpt | null;
  selectedExcerptTranslation: string;
  selectedExcerptTranslating: boolean;
  selectedExcerptError: string;
  aiConfigured: boolean;
  onAppendSelectedExcerptToQa: () => void;
  onTranslateSelectedExcerpt: () => void;
  onClearSelectedExcerpt: () => void;
  onCollapse?: () => void;
}

function TranslateDrawerContent({
  selectedExcerpt,
  selectedExcerptTranslation,
  selectedExcerptTranslating,
  selectedExcerptError,
  aiConfigured,
  onAppendSelectedExcerptToQa,
  onTranslateSelectedExcerpt,
  onClearSelectedExcerpt,
  onCollapse,
}: TranslateDrawerContentProps) {
  return (
    <div className="h-full overflow-y-auto px-4 py-4">
      <SelectionPanel
        selectedExcerpt={selectedExcerpt}
        selectedExcerptTranslation={selectedExcerptTranslation}
        selectedExcerptTranslating={selectedExcerptTranslating}
        selectedExcerptError={selectedExcerptError}
        aiConfigured={aiConfigured}
        onAppendSelectedExcerptToQa={onAppendSelectedExcerptToQa}
        onTranslateSelectedExcerpt={onTranslateSelectedExcerpt}
        onClearSelectedExcerpt={onClearSelectedExcerpt}
        onCollapse={onCollapse}
      />
    </div>
  );
}

function stripHtmlTags(value: string): string {
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function truncatePreview(value: string, maxLength = 480): string {
  if (!value) {
    return '';
  }
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength)}...`;
}

function renderRelatedNoteContent(note: ZoteroRelatedNote): string {
  if (note.contentFormat === 'html') {
    return stripHtmlTags(note.content);
  }
  return note.content;
}

function InfoDrawerContent(props: MetadataPanelProps) {
  return (
    <div className="h-full overflow-y-auto px-4 py-4">
      <MetadataPanel {...props} />
    </div>
  );
}

export interface NotesDrawerContentProps {
  activeBlockSummary?: string;
  workspaceNoteMarkdown: string;
  zoteroRelatedNotes: ZoteroRelatedNote[];
  zoteroRelatedNotesLoading: boolean;
  zoteroRelatedNotesError: string;
  selectedExcerpt: SelectedExcerpt | null;
  onWorkspaceNoteChange: (value: string) => void;
  onAppendSelectedExcerptToNote: () => void;
}

type WorkspaceNoteViewMode = 'split' | 'edit' | 'preview';

function NotesDrawerContent({
  activeBlockSummary,
  workspaceNoteMarkdown,
  zoteroRelatedNotes,
  zoteroRelatedNotesLoading,
  zoteroRelatedNotesError,
  selectedExcerpt,
  onWorkspaceNoteChange,
  onAppendSelectedExcerptToNote,
}: NotesDrawerContentProps) {
  const l = useLocaleText();
  const [viewMode, setViewMode] = useState<WorkspaceNoteViewMode>('split');
  const noteText = workspaceNoteMarkdown.trim();
  const noteStats = {
    characters: workspaceNoteMarkdown.length,
    lines: workspaceNoteMarkdown ? workspaceNoteMarkdown.split(/\r?\n/).length : 0,
  };
  const viewModeOptions: Array<{ key: WorkspaceNoteViewMode; label: string }> = [
    { key: 'split', label: l('对照', 'Split') },
    { key: 'edit', label: l('编辑', 'Edit') },
    { key: 'preview', label: l('预览', 'Preview') },
  ];

  return (
    <div className="h-full overflow-y-auto px-4 py-4">
      <div className="space-y-4">
        {activeBlockSummary ? (
          <SectionCard
            title={l('当前块概览', 'Active Block Overview')}
            description={l(
              '来自当前激活块的上下文信息，可直接用于整理笔记。',
              'Context from the active block that you can reuse in your notes.',
            )}
            icon={<BookOpenText className="h-4 w-4" strokeWidth={1.8} />}
          >
            <MarkdownPreview content={activeBlockSummary} />
          </SectionCard>
        ) : null}

        <SectionCard
          title={l('工作区笔记', 'Workspace Notes')}
          description={l(
            '支持 Markdown，输入时会实时渲染预览，并自动保存到当前文档的阅读记录。',
            'Supports Markdown with live preview and auto-save into the current document history.',
          )}
          icon={<FileText className="h-4 w-4" strokeWidth={1.8} />}
          contentClassName="space-y-3"
          actions={
            <div className="inline-flex rounded-xl border border-[var(--pq-border)] bg-[var(--pq-surface-2)] p-0.5">
              {viewModeOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setViewMode(option.key)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                    viewMode === option.key
                      ? 'bg-[var(--pq-surface-1)] text-[var(--pq-text)] shadow-[var(--pq-shadow-sm)]'
                      : 'text-[var(--pq-text-muted)] hover:text-[var(--pq-text)]',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          }
        >
          {viewMode !== 'preview' ? (
            <div>
              <textarea
                value={workspaceNoteMarkdown}
                onChange={(event) => onWorkspaceNoteChange(event.target.value)}
                placeholder={l(
                  '在这里输入 Markdown 笔记，例如：\n\n## 核心观点\n- 方法\n- 实验\n\n$$E = mc^2$$',
                  'Write Markdown notes here, for example:\n\n## Key Ideas\n- Method\n- Experiments\n\n$$E = mc^2$$',
                )}
                className={cn(
                  'pq-input w-full resize-y px-3.5 py-3 font-mono text-sm leading-7',
                  viewMode === 'split' ? 'min-h-[180px]' : 'min-h-[360px]',
                )}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--pq-text-faint)]">
                <span>
                  {l(
                    `${noteStats.characters} 字符 · ${noteStats.lines} 行`,
                    `${noteStats.characters} chars · ${noteStats.lines} lines`,
                  )}
                </span>
                <span>{l('实时保存', 'Auto-saved')}</span>
              </div>
            </div>
          ) : null}

          {viewMode !== 'edit' ? (
            <div className="rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-surface-2)]/60 px-4 py-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--pq-text-faint)]">
                  {l('实时预览', 'Live Preview')}
                </div>
                <span className="rounded-full border border-emerald-500/25 bg-[var(--pq-success-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--pq-success)]">
                  Markdown
                </span>
              </div>
              {noteText ? (
                <MarkdownPreview content={workspaceNoteMarkdown} normalizeMath={false} />
              ) : (
                <HintPanel icon={<FileText className="h-4 w-4" strokeWidth={1.8} />}>
                  {l(
                    '开始输入后，这里会同步渲染标题、列表、表格、公式和代码块。',
                    'Start typing to render headings, lists, tables, math, and code blocks here.',
                  )}
                </HintPanel>
              )}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onAppendSelectedExcerptToNote}
              disabled={!selectedExcerpt}
              className="pq-button-primary h-9 px-3.5 text-xs disabled:opacity-60 sm:text-sm"
            >
              {l('插入选中文本', 'Insert Selection')}
            </button>
          </div>
        </SectionCard>

        <SectionCard
          title={l('关联笔记', 'Related Notes')}
          description={l(
            '显示从 Zotero 或本地 Markdown 文档提取的相关笔记。',
            'Show notes collected from Zotero or local Markdown documents.',
          )}
          icon={<FileJson className="h-4 w-4" strokeWidth={1.8} />}
          contentClassName="space-y-3"
        >
          {zoteroRelatedNotesLoading ? (
            <div className="space-y-3">
              <div className="h-24 animate-pulse rounded-[var(--pq-radius-md)] bg-[var(--pq-surface-2)]" />
              <div className="h-24 animate-pulse rounded-[var(--pq-radius-md)] bg-[var(--pq-surface-2)]" />
            </div>
          ) : zoteroRelatedNotesError ? (
            <div className="rounded-[var(--pq-radius-md)] border border-rose-500/25 bg-[var(--pq-error-bg)] px-4 py-3 text-sm text-[var(--pq-error)]">
              {zoteroRelatedNotesError}
            </div>
          ) : zoteroRelatedNotes.length > 0 ? (
            zoteroRelatedNotes.map((note) => {
              const previewContent = truncatePreview(renderRelatedNoteContent(note), 560);
              return (
                <div
                  key={note.id}
                  className="rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-surface-2)]/65 p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--pq-text)]">
                        {note.title || l('未命名笔记', 'Untitled Note')}
                      </div>
                      <div className="mt-1 text-xs text-[var(--pq-text-faint)]">{note.sourceLabel}</div>
                    </div>
                    <span className="pq-chip px-2 py-0.5 text-[11px]">
                      {note.kind}
                    </span>
                  </div>
                  <div className="mt-3">
                    {note.contentFormat === 'markdown' ? (
                      <MarkdownPreview content={previewContent} />
                    ) : (
                      <div className="whitespace-pre-wrap text-sm leading-7 text-[var(--pq-text-secondary)]">
                        {previewContent || l('无可显示内容', 'No preview available')}
                      </div>
                    )}
                  </div>
                  {note.filePath ? (
                    <div className="mt-3 break-all text-[11px] text-[var(--pq-text-faint)]">{note.filePath}</div>
                  ) : null}
                </div>
              );
            })
          ) : (
            <HintPanel icon={<FileJson className="h-4 w-4" strokeWidth={1.8} />}>
              {l(
                '暂无关联 Zotero 笔记或 Markdown 文件。',
                'No related Zotero notes or Markdown files are available yet.',
              )}
            </HintPanel>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

export { InfoDrawerContent, NotesDrawerContent, TranslateDrawerContent };
