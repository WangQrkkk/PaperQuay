import type { Dispatch, SetStateAction, ReactNode } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  Highlighter,
  Loader2,
  MousePointer2,
  PenTool,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import {
  getPdfAnnotationColorValue,
  PDF_ANNOTATION_COLOR_PRESETS,
  type PdfAnnotationColorTool,
  type PdfAnnotationToolColors,
} from './annotationColors';
import {
  getPdfAnnotationColorLabel,
  getPercentProgress,
} from './pdfViewerUtils';

type Localize = (zh: string, en: string) => string;

export type AnnotationEditorTool = 'none' | 'freetext' | 'ink';

type ToolbarToolKey = 'select' | 'highlight' | 'freetext' | 'ink';
type EditableToolbarToolKey = Extract<ToolbarToolKey, 'freetext' | 'ink'>;

interface ToolbarTool {
  key: ToolbarToolKey;
  label: string;
  icon: ReactNode;
}

interface PdfViewerToolbarProps {
  activeColorTool: PdfAnnotationColorTool;
  annotationColors: PdfAnnotationToolColors;
  canShowReadingHeatmapBar: boolean;
  currentPage: number;
  documentError: string;
  editorTool: AnnotationEditorTool;
  enableReadingHeatmap: boolean;
  hasLiveTextSelection: boolean;
  hasSelectedEditor: boolean;
  hideToolbar: boolean;
  l: Localize;
  loading: boolean;
  onActiveColorToolChange: Dispatch<SetStateAction<PdfAnnotationColorTool>>;
  onAnnotationToolColorChange: (tool: PdfAnnotationColorTool, value: string) => void;
  onCreateHighlight: () => void | Promise<void>;
  onDeleteSelected: () => void;
  onEditorToolChange: Dispatch<SetStateAction<AnnotationEditorTool>>;
  onSave: () => void | Promise<void>;
  onScrollToPage: (pageIndex: number) => void;
  onToggleReadingHeatmapBar: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  pageCount: number;
  readingHeatmapToggleLabel: string;
  saveMessage: string;
  saving: boolean;
  showReadingHeatmapBar: boolean;
  translating: boolean;
  translationProgressCompleted: number;
  translationProgressTotal: number;
  zoomLabel: string;
}

export function PdfViewerToolbar({
  activeColorTool,
  annotationColors,
  canShowReadingHeatmapBar,
  currentPage,
  documentError,
  editorTool,
  enableReadingHeatmap,
  hasLiveTextSelection,
  hasSelectedEditor,
  hideToolbar,
  l,
  loading,
  onActiveColorToolChange,
  onAnnotationToolColorChange,
  onCreateHighlight,
  onDeleteSelected,
  onEditorToolChange,
  onSave,
  onScrollToPage,
  onToggleReadingHeatmapBar,
  onZoomIn,
  onZoomOut,
  pageCount,
  readingHeatmapToggleLabel,
  saveMessage,
  saving,
  showReadingHeatmapBar,
  translating,
  translationProgressCompleted,
  translationProgressTotal,
  zoomLabel,
}: PdfViewerToolbarProps) {
  const activeToolColor = annotationColors[activeColorTool];
  const translationProgressRatio = getPercentProgress(
    translationProgressCompleted,
    translationProgressTotal,
  );
  const toolbarTools: ToolbarTool[] = [
    {
      key: 'select',
      label: l('选择联动', 'Select & Link'),
      icon: <MousePointer2 className="h-4 w-4" strokeWidth={1.8} />,
    },
    {
      key: 'highlight',
      label: l('高亮', 'Highlight'),
      icon: <Highlighter className="h-4 w-4" strokeWidth={1.8} />,
    },
    {
      key: 'freetext',
      label: l('文本', 'Text'),
      icon: <Type className="h-4 w-4" strokeWidth={1.8} />,
    },
    {
      key: 'ink',
      label: l('手写', 'Ink'),
      icon: <PenTool className="h-4 w-4" strokeWidth={1.8} />,
    },
  ];

  const getToolLabel = (key: ToolbarToolKey) => {
    if (key === 'select') return l('选择联动', 'Select & Link');
    if (key === 'highlight') return l('高亮', 'Highlight');
    if (key === 'freetext') return l('文本批注', 'Text Annotation');
    return l('手写批注', 'Ink Annotation');
  };

  return (
    <div className={cn(
      'border-b border-[var(--pq-border)] bg-[var(--pq-surface-1)]/92 px-3 py-2 backdrop-blur-xl',
      hideToolbar && 'hidden',
    )}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--pq-border)] bg-[var(--pq-surface-2)] p-0.5">
          {toolbarTools.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (item.key === 'highlight') {
                  onActiveColorToolChange('highlight');
                  void onCreateHighlight();
                  return;
                }

                if (item.key === 'select') {
                  onEditorToolChange('none');
                  return;
                }

                const editableTool = item.key as EditableToolbarToolKey;
                onActiveColorToolChange(editableTool);
                onEditorToolChange((current) => (current === editableTool ? 'none' : editableTool));
              }}
              disabled={
                item.key === 'highlight'
                  ? !hasLiveTextSelection || editorTool !== 'none' || loading || saving
                  : loading || saving
              }
              title={getToolLabel(item.key)}
              aria-label={getToolLabel(item.key)}
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-lg border text-[var(--pq-text-muted)] transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-45',
                ((item.key === 'select' && editorTool === 'none') ||
                  (item.key !== 'select' &&
                    item.key !== 'highlight' &&
                    editorTool === item.key))
                  ? 'border-[var(--pq-accent-border)] bg-[var(--pq-surface-1)] text-[var(--pq-accent)] shadow-[var(--pq-shadow-sm)]'
                  : 'border-transparent bg-transparent hover:border-[var(--pq-border)] hover:bg-[var(--pq-surface-1)] hover:text-[var(--pq-text)]',
              )}
            >
              {item.icon}
            </button>
          ))}
        </div>

        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--pq-border)] bg-[var(--pq-surface-2)]/80 px-2 py-1">
          <div className="flex items-center gap-1.5">
            {PDF_ANNOTATION_COLOR_PRESETS.map((preset) => {
              const colorValue = getPdfAnnotationColorValue(preset, activeColorTool);
              const active = colorValue.toLowerCase() === activeToolColor.toLowerCase();
              const colorLabel = getPdfAnnotationColorLabel(preset.id, l);

              return (
                <button
                  key={`${activeColorTool}-${preset.id}`}
                  type="button"
                  onClick={() => onAnnotationToolColorChange(activeColorTool, colorValue)}
                  className={cn(
                    'h-5 w-5 rounded-full border-2 transition-all duration-150',
                    active
                      ? 'scale-110 border-[var(--pq-text)] ring-2 ring-[var(--pq-surface-1)]'
                      : 'border-[var(--pq-surface-1)] hover:scale-105 hover:border-[var(--pq-border-strong)]',
                  )}
                  style={{ backgroundColor: colorValue }}
                  title={colorLabel}
                  aria-label={colorLabel}
                />
              );
            })}
          </div>
          <label
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--pq-border)] bg-[var(--pq-surface-1)] px-2 py-0.5 text-[11px] font-medium text-[var(--pq-text-muted)] transition hover:border-[var(--pq-border-strong)] hover:text-[var(--pq-text)]"
            title={l('自定义颜色', 'Custom color')}
          >
            <input
              type="color"
              value={activeToolColor}
              onChange={(event) => onAnnotationToolColorChange(activeColorTool, event.target.value)}
              className="sr-only"
            />
            <span
              className="h-3.5 w-3.5 rounded-full border border-[var(--pq-border)]"
              style={{ backgroundColor: activeToolColor }}
            />
            <span className="hidden sm:inline">{l('自定义', 'Custom')}</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="pq-chip h-7 px-2.5 text-[11.5px] font-medium tabular-nums">
            {l(`${currentPage}/${Math.max(pageCount, 1)} 页`, `P.${currentPage}/${Math.max(pageCount, 1)}`)}
          </div>
          <div className="pq-chip h-7 px-2.5 text-[11.5px] font-medium tabular-nums">
            {zoomLabel}
          </div>
          <button
            type="button"
            onClick={() => onScrollToPage(Math.max(0, currentPage - 2))}
            className="pq-icon-button h-8 w-8 border border-[var(--pq-border)] bg-[var(--pq-surface-1)]"
            title={l('上一页', 'Previous page')}
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={1.9} />
          </button>
          <button
            type="button"
            onClick={() => onScrollToPage(Math.min(Math.max(pageCount - 1, 0), currentPage))}
            className="pq-icon-button h-8 w-8 border border-[var(--pq-border)] bg-[var(--pq-surface-1)]"
            title={l('下一页', 'Next page')}
          >
            <ChevronRight className="h-4 w-4" strokeWidth={1.9} />
          </button>
          <button
            type="button"
            onClick={onZoomOut}
            className="pq-icon-button h-8 w-8 border border-[var(--pq-border)] bg-[var(--pq-surface-1)]"
            title={l('缩小', 'Zoom out')}
          >
            <ZoomOut className="h-4 w-4" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            className="pq-icon-button h-8 w-8 border border-[var(--pq-border)] bg-[var(--pq-surface-1)]"
            title={l('放大', 'Zoom in')}
          >
            <ZoomIn className="h-4 w-4" strokeWidth={1.8} />
          </button>
          {enableReadingHeatmap ? (
            <button
              type="button"
              onClick={onToggleReadingHeatmapBar}
              disabled={!canShowReadingHeatmapBar}
              className={cn(
                'pq-icon-button h-8 w-8 border disabled:cursor-not-allowed disabled:opacity-45',
                showReadingHeatmapBar
                  ? 'border-[var(--pq-accent-border)] bg-[var(--pq-accent-bg)] text-[var(--pq-accent)]'
                  : 'border-[var(--pq-border)] bg-[var(--pq-surface-1)]',
              )}
              title={readingHeatmapToggleLabel}
              aria-label={readingHeatmapToggleLabel}
            >
              <Activity className="h-4 w-4" strokeWidth={1.8} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!hasSelectedEditor || loading || saving}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-[var(--pq-radius-sm)] border px-2.5 text-xs font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-45',
              hasSelectedEditor && !loading && !saving
                ? 'border-rose-500/30 bg-[var(--pq-error-bg)] text-[var(--pq-error)]'
                : 'border-[var(--pq-border)] bg-[var(--pq-surface-1)] text-[var(--pq-text-faint)]',
            )}
            title={l('删除当前选中的 PDF 批注', 'Delete the selected PDF annotation')}
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span className="hidden xl:inline">{l('删除批注', 'Delete')}</span>
          </button>
          <button
            type="button"
            onClick={() => void onSave()}
            disabled={saving || loading}
            className="pq-button-primary h-8 px-2.5 text-xs disabled:opacity-55"
            title={l('导出批注 PDF', 'Export Annotated PDF')}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.8} />
            ) : (
              <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
            )}
            <span className="hidden sm:inline">
              {saving ? l('导出中...', 'Exporting...') : l('导出 PDF', 'Export PDF')}
            </span>
          </button>
        </div>
      </div>

      {saveMessage ? <div className="mt-1.5 text-xs text-[var(--pq-success)]">{saveMessage}</div> : null}
      {documentError ? <div className="mt-1.5 text-xs text-[var(--pq-error)]">{documentError}</div> : null}
      {translating && translationProgressTotal > 0 ? (
        <div className="mt-2 rounded-[var(--pq-radius-sm)] border border-[var(--pq-accent-border)] bg-[var(--pq-accent-soft)] px-3 py-2">
          <div className="flex items-center justify-between gap-3 text-xs font-medium text-[var(--pq-accent)]">
            <span>{l('MinerU 块翻译进度', 'MinerU block translation progress')}</span>
            <span className="tabular-nums">
              {translationProgressCompleted}/{translationProgressTotal}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--pq-surface-3)]">
            <div
              className="h-full rounded-full bg-[var(--pq-accent)] transition-all duration-300"
              style={{ width: `${translationProgressRatio}%` }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
