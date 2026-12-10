import { ArrowRight, CircleStop, FileJson, FileText, Languages, ScanSearch, Sparkles } from 'lucide-react';
import { useLocaleText } from '../../i18n/uiLanguage';
import type { PaperSummary, PositionedMineruBlock } from '../../types/reader';
import { SectionCard, SummaryPanel } from './AssistantSidebar';
import type { ReaderWorkspaceDocument } from './readerWorkspaceShared';

export interface ReaderWorkspaceOverviewProps {
  currentDocument: ReaderWorkspaceDocument;
  selectedSectionTitle: string;
  currentPdfName: string;
  currentJsonName: string;
  loading: boolean;
  translating: boolean;
  translationCancelling: boolean;
  blocks: PositionedMineruBlock[];
  translationProgressCompleted: number;
  translationProgressTotal: number;
  paperSummary: PaperSummary | null;
  paperSummaryLoading: boolean;
  paperSummaryError: string;
  onGenerateSummary: () => void;
  onEnterReading: () => void;
  onOpenMineruJson: () => void;
  onCloudParse: () => void;
  onTranslateDocument: () => void;
  onCancelTranslateDocument: () => void;
  aiConfigured: boolean;
}

function InlineProgressBar({
  completed,
  total,
  label,
}: {
  completed: number;
  total: number;
  label?: string;
}) {
  if (total <= 0) {
    return null;
  }

  const ratio = Math.min(100, Math.max(0, (completed / total) * 100));

  return (
    <div className="pq-card px-4 py-3">
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="font-medium text-[var(--pq-text)]">
          {label || '处理进度'}
        </div>
        <div className="tabular-nums text-[var(--pq-text-muted)]">
          {completed}/{total}
        </div>
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--pq-surface-3)]">
        <div
          className="h-full rounded-full bg-[var(--pq-accent)] transition-all duration-300"
          style={{ width: `${ratio}%` }}
        />
      </div>
    </div>
  );
}

export function ReaderWorkspaceOverview({
  currentDocument,
  selectedSectionTitle,
  currentPdfName,
  currentJsonName,
  loading,
  translating,
  translationCancelling,
  blocks,
  translationProgressCompleted,
  translationProgressTotal,
  paperSummary,
  paperSummaryLoading,
  paperSummaryError,
  onGenerateSummary,
  onEnterReading,
  onOpenMineruJson,
  onCloudParse,
  onTranslateDocument,
  onCancelTranslateDocument,
  aiConfigured,
}: ReaderWorkspaceOverviewProps) {
  const l = useLocaleText();
  const sourceLabel =
    currentDocument.source === 'standalone'
      ? l('独立文献', 'Standalone Document')
      : `${l('本地文库', 'Local Library')} / ${selectedSectionTitle}`;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto grid max-w-6xl gap-5 xl:grid-cols-[minmax(0,1.4fr)_340px]">
        <div className="min-w-0 space-y-5">
          <section
            data-tour="overview-actions"
            className="pq-card p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 sm:gap-5">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center rounded-full border border-[var(--pq-accent-border)] bg-[var(--pq-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--pq-accent)]">
                  {l('论文概览', 'Paper Overview')}
                </div>
                <h2 className="mt-3.5 text-xl font-semibold leading-snug tracking-tight text-[var(--pq-text)] sm:text-2xl xl:text-[26px]">
                  {currentDocument.title}
                </h2>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[var(--pq-text-muted)] sm:text-sm">
                  <span>{currentDocument.creators || l('未知作者', 'Unknown Author')}</span>
                  {currentDocument.year ? <span>· {currentDocument.year}</span> : null}
                  <span>· {sourceLabel}</span>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onEnterReading}
                  className="pq-button-primary h-9 px-4 text-sm"
                >
                  {l('进入阅读', 'Start Reading')}
                  <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  data-tour="overview-mineru-parse"
                  onClick={onCloudParse}
                  disabled={loading}
                  className="pq-button h-9 px-3.5 text-sm disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" strokeWidth={1.8} />
                  {l('MinerU 解析', 'MinerU Parse')}
                </button>
                <button
                  type="button"
                  data-tour="overview-translate-document"
                  onClick={translating ? onCancelTranslateDocument : onTranslateDocument}
                  disabled={translating ? translationCancelling : loading || blocks.length === 0}
                  className={[
                    'h-9 px-3.5 text-sm disabled:opacity-60',
                    translating
                      ? 'inline-flex items-center justify-center gap-2 rounded-[var(--pq-radius-sm)] border border-rose-500/30 bg-[var(--pq-error-bg)] font-semibold text-[var(--pq-error)] transition'
                      : 'pq-button',
                  ].join(' ')}
                >
                  {translating ? (
                    <CircleStop className="h-4 w-4" strokeWidth={1.8} />
                  ) : (
                    <Languages className="h-4 w-4" strokeWidth={1.8} />
                  )}
                  {translating
                    ? translationCancelling
                      ? l('取消中...', 'Cancelling...')
                      : l('取消翻译', 'Cancel Translation')
                    : l('翻译全文', 'Translate Document')}
                </button>
              </div>
            </div>
          </section>

          {translating ? (
            <InlineProgressBar
              completed={translationProgressCompleted}
              total={translationProgressTotal}
              label={
                translationCancelling
                  ? l('正在取消全文翻译', 'Cancelling Full Translation')
                  : l('MinerU 结构块翻译进度', 'MinerU Block Translation Progress')
              }
            />
          ) : null}

          <div data-tour="ai-summary">
            <SummaryPanel
              paperSummary={paperSummary}
              loading={paperSummaryLoading}
              error={paperSummaryError}
              hasBlocks={blocks.length > 0}
              aiConfigured={aiConfigured}
              onGenerateSummary={onGenerateSummary}
            />
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          <SectionCard
            title={l('论文信息', 'Document Info')}
            description={l(
              '显示当前文档的文件状态、结构化结果和后续入口。',
              'Show the file status, structured parsing result, and next actions for the current document.',
            )}
            icon={<ScanSearch className="h-4 w-4" strokeWidth={1.8} />}
            contentClassName="space-y-3"
          >
            <div className="rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-surface-2)]/70 px-3.5 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--pq-text-faint)]">
                {l('来源', 'Source')}
              </div>
              <div className="mt-1.5 text-sm leading-6 text-[var(--pq-text)]">{sourceLabel}</div>
            </div>

            <div className="rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-surface-2)]/70 px-3.5 py-3">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--pq-text-faint)]">
                <FileText className="h-3.5 w-3.5" strokeWidth={1.8} />
                PDF
              </div>
              <div className="mt-1.5 break-words text-sm leading-6 text-[var(--pq-text)]">
                {currentPdfName || l('未加载 PDF', 'No PDF Loaded')}
              </div>
            </div>

            <div className="rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-surface-2)]/70 px-3.5 py-3">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--pq-text-faint)]">
                <FileJson className="h-3.5 w-3.5" strokeWidth={1.8} />
                MinerU JSON
              </div>
              <div className="mt-1.5 break-words text-sm leading-6 text-[var(--pq-text)]">
                {currentJsonName || l('未加载 JSON', 'No JSON Loaded')}
              </div>
            </div>

            <div className="rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-surface-2)]/70 px-3.5 py-3 text-sm leading-6 text-[var(--pq-text-muted)]">
              {loading || translating
                ? l('正在处理中，请稍候...', 'Processing, please wait...')
                : blocks.length > 0
                  ? l(
                      `已检测到 ${blocks.length} 个结构块，可以直接切换到双栏对照阅读。`,
                      `Detected ${blocks.length} structured blocks. You can switch to Dual Pane reading immediately.`,
                    )
                  : l(
                      '当前还没有结构块，请先加载 JSON 或执行 MinerU 解析。',
                      'No structured blocks are available yet. Load a JSON file or run MinerU parsing first.',
                    )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenMineruJson}
                disabled={loading}
                className="pq-button h-9 px-3.5 text-sm disabled:opacity-60"
              >
                <FileJson className="h-4 w-4" strokeWidth={1.8} />
                {l('打开 JSON', 'Open JSON')}
              </button>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
