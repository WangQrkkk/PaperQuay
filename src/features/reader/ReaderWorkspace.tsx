import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import { Minimize2 } from 'lucide-react';
import BlockViewer from '../blocks/BlockViewer';
import PdfViewer from '../pdf/PdfViewer';
import { useContainerWidth } from '../../hooks/useContainerWidth';
import { useLocaleText } from '../../i18n/uiLanguage';
import { ReaderWorkspaceOverview } from './readerWorkspaceOverview';
import { ReaderWorkspaceHeader } from './readerWorkspaceHeader';
import { FloatingAssistantPanel, SelectionQuickActions } from './readerWorkspaceOverlays';
import {
  formatReaderDocumentSource,
  type ReaderWorkspaceDocument,
} from './readerWorkspaceShared';
import type { Note } from '../../types/notes';
import type {
  DocumentChatAttachment,
  DocumentChatCitation,
  DocumentChatMessage,
  DocumentChatRenderMode,
  DocumentChatSession,
  ModelReasoningEffort,
  PaperAnnotation,
  PaperSummary,
  PdfHighlightTarget,
  PdfBlockSelectContext,
  PdfReadingHeatmap,
  PdfScrollPosition,
  PdfSource,
  PositionedMineruBlock,
  QaModelPreset,
  ReaderViewMode,
  SelectedExcerpt,
  TextSelectionPayload,
  TextSelectionSource,
  TranslationDisplayMode,
  TranslationMap,
  WorkspaceStage,
} from '../../types/reader';

interface ReaderWorkspaceProps {
  active: boolean;
  currentDocument: ReaderWorkspaceDocument;
  selectedSectionTitle: string;
  currentPdfName: string;
  currentJsonName: string;
  mineruPath: string;
  translatedCount: number;
  translationProgressCompleted: number;
  translationProgressTotal: number;
  workspaceStage: WorkspaceStage;
  onStageChange: (stage: WorkspaceStage) => void;
  readingViewMode: ReaderViewMode;
  onReadingViewModeChange: (mode: ReaderViewMode) => void;
  loading: boolean;
  translating: boolean;
  translationCancelling: boolean;
  error: string;
  statusMessage: string;
  activeBlockSummary: string;
  currentPdfVariantLabel: string;
  canOpenOriginalPdf: boolean;
  onOpenOriginalPdf: () => void;
  currentPdfPath: string;
  availablePdfOptions: Array<{
    path: string;
    label: string;
  }>;
  onCurrentPdfPathChange: (path: string) => void;
  pdfAnnotationSaveDirectory: string;
  originalPdfPath: string;
  pdfSource: PdfSource;
  pdfData: Uint8Array | null;
  pdfScrollPosition: PdfScrollPosition | null;
  pdfReadingHeatmap: PdfReadingHeatmap | null;
  onPdfScrollPositionChange: (position: PdfScrollPosition) => void;
  onPdfReadingHeatmapChange: (heatmap: PdfReadingHeatmap) => void;
  blocks: PositionedMineruBlock[];
  translations: TranslationMap;
  translationDisplayMode: TranslationDisplayMode;
  translationLanguageLabel: string;
  activeBlockId: string | null;
  hoveredBlockId: string | null;
  activePdfHighlight: PdfHighlightTarget | null;
  pdfHighlightSignal: number;
  blockScrollSignal: number;
  smoothScroll: boolean;
  enablePdfReadingHeatmap: boolean;
  softPageShadow: boolean;
  compactReading: boolean;
  showBlockMeta: boolean;
  hidePageDecorationsInBlockView: boolean;
  leftPaneWidthRatio: number;
  layoutRef: RefObject<HTMLDivElement>;
  onStartResize: () => void;
  onResetLayout: () => void;
  onPdfBlockHover: (block: PositionedMineruBlock | null) => void;
  onPdfBlockSelect: (block: PositionedMineruBlock, context?: PdfBlockSelectContext) => void;
  onBlockClick: (block: PositionedMineruBlock) => void;
  onAddBlockToNote: (block: PositionedMineruBlock, selection: TextSelectionPayload) => void;
  onRetranslateBlock: (block: PositionedMineruBlock) => void;
  onTranslationDisplayModeChange: (mode: TranslationDisplayMode) => void;
  onTextSelect: (selection: TextSelectionPayload, source: TextSelectionSource) => void;
  onOpenStandalonePdf: () => void;
  onOpenMineruJson: () => void;
  onCloudParse: () => void;
  onTranslateDocument: () => void;
  onCancelTranslateDocument: () => void;
  onOpenPreferences: () => void;
  notes: Note[];
  onAddSelectionToNote: () => void;
  annotations: PaperAnnotation[];
  selectedAnnotationId: string | null;
  onSelectAnnotation: (annotationId: string) => void;
  paperSummary: PaperSummary | null;
  paperSummaryLoading: boolean;
  paperSummaryError: string;
  onGenerateSummary: () => void;
  qaSessions: DocumentChatSession[];
  selectedQaSessionId: string;
  qaMessages: DocumentChatMessage[];
  qaInput: string;
  qaAttachments: DocumentChatAttachment[];
  qaModelPresets: QaModelPreset[];
  selectedQaPresetId: string;
  qaRagEnabled: boolean;
  qaAnswerRenderMode: DocumentChatRenderMode;
  qaReasoningEffort: ModelReasoningEffort;
  screenshotLoading: boolean;
  qaRunningSessionIds?: string[];
  onQaInputChange: (value: string) => void;
  onQaSubmit: (inputOverride?: string) => void;
  onQaPresetChange: (presetId: string) => void;
  onQaRagEnabledChange: (value: boolean) => void;
  onQaAnswerRenderModeChange: (mode: DocumentChatRenderMode) => void;
  onQaReasoningEffortChange: (reasoningEffort: ModelReasoningEffort) => void;
  onQaSessionCreate: () => void;
  onQaSessionSelect: (sessionId: string) => void;
  onQaSessionDelete: (sessionId: string) => void;
  onSelectImageAttachments: () => void;
  onSelectFileAttachments: () => void;
  onCaptureScreenshot: () => void;
  onRemoveAttachment: (attachmentId: string) => void;
  onCitationClick: (citation: DocumentChatCitation) => void;
  onSaveAssistantMessageAsNote: (message: DocumentChatMessage) => void;
  qaLoading: boolean;
  qaError: string;
  selectedExcerpt: SelectedExcerpt | null;
  selectedExcerptTranslation: string;
  selectedExcerptTranslating: boolean;
  selectedExcerptError: string;
  autoTranslateSelection: boolean;
  onAppendSelectedExcerptToQa: () => void;
  onTranslateSelectedExcerpt: () => void;
  onClearSelectedExcerpt: () => void;
  onPdfAnnotationSaveSuccess: (path: string) => void;
  aiConfigured: boolean;
  assistantDetached: boolean;
  leftSidebarCollapsed: boolean;
  onToggleLeftSidebar: () => void;
  onAttachAssistant: () => void;
  showLibraryToggle?: boolean;
}

function ReadingStage(props: ReaderWorkspaceProps & { immersiveReading: boolean }) {
  const l = useLocaleText();
  const {
    blocks,
    translations,
    translationDisplayMode,
    readingViewMode,
    activeBlockId,
    hoveredBlockId,
    activePdfHighlight,
    pdfHighlightSignal,
    immersiveReading,
    blockScrollSignal,
    smoothScroll,
    enablePdfReadingHeatmap,
    softPageShadow,
    compactReading,
    showBlockMeta,
    hidePageDecorationsInBlockView,
    leftPaneWidthRatio,
    layoutRef,
    pdfSource,
    pdfData,
    pdfScrollPosition,
    pdfReadingHeatmap,
    currentPdfName,
    currentJsonName,
    mineruPath,
    translatedCount,
    translationProgressCompleted,
    translationProgressTotal,
    translating,
    translationCancelling,
    currentDocument,
    selectedSectionTitle,
    statusMessage,
    pdfAnnotationSaveDirectory,
    originalPdfPath,
    onPdfScrollPositionChange,
    onPdfReadingHeatmapChange,
    onStartResize,
    onResetLayout,
    onPdfBlockHover,
    onPdfBlockSelect,
    onBlockClick,
    onAddBlockToNote,
    onRetranslateBlock,
    onTextSelect,
    qaSessions,
    selectedQaSessionId,
    qaMessages,
    qaInput,
    qaAttachments,
    qaModelPresets,
    selectedQaPresetId,
    qaRagEnabled,
    qaAnswerRenderMode,
    qaReasoningEffort,
    qaLoading,
    qaRunningSessionIds,
    qaError,
    screenshotLoading,
    selectedExcerpt,
    selectedExcerptTranslation,
    selectedExcerptTranslating,
    selectedExcerptError,
    notes,
    annotations,
    selectedAnnotationId,
    onQaInputChange,
    onQaSubmit,
    onQaPresetChange,
    onQaRagEnabledChange,
    onQaAnswerRenderModeChange,
    onQaReasoningEffortChange,
    onQaSessionCreate,
    onQaSessionSelect,
    onQaSessionDelete,
    onSelectImageAttachments,
    onSelectFileAttachments,
    onCaptureScreenshot,
    onRemoveAttachment,
    onCitationClick,
    onAddSelectionToNote,
    onSaveAssistantMessageAsNote,
    onAppendSelectedExcerptToQa,
    onTranslateSelectedExcerpt,
    onClearSelectedExcerpt,
    onPdfAnnotationSaveSuccess,
    onSelectAnnotation,
    aiConfigured,
    onReadingViewModeChange,
    active,
  } = props;
  const showDualPane = readingViewMode === 'dual-pane';
  const readingLayoutWidth = useContainerWidth(layoutRef, 1100);
  const stackDualPaneVertically = showDualPane && readingLayoutWidth < 680;
  const matchesCurrentDocument = useCallback(
    (paperId?: string | null) => {
      const value = paperId?.trim();

      if (!value) {
        return true;
      }

      return value === currentDocument.workspaceId || value === currentDocument.itemKey;
    },
    [currentDocument.itemKey, currentDocument.workspaceId],
  );
  const notePdfAnnotations = useMemo<PaperAnnotation[]>(() => {
    const output: PaperAnnotation[] = [];

    for (const note of notes) {
      for (const anchor of note.anchors) {
        if (!matchesCurrentDocument(anchor.paperId || note.paperId)) {
          continue;
        }

        const location = anchor.pdfLocation;
        if (!location?.bbox || !location.pageNumber) continue;

        output.push({
          id: `note-anchor:${note.id}:${anchor.id}`,
          blockId: `note-anchor:${note.id}:${anchor.id}`,
          blockType: 'note-anchor',
          pageIndex: Math.max(0, location.pageNumber - 1),
          bbox: location.bbox,
          bboxCoordinateSystem: location.bboxCoordinateSystem,
          bboxPageSize: location.bboxPageSize,
          note: anchor.label || note.title || note.content,
          quote: anchor.excerpt,
          createdAt: anchor.createdAt,
          updatedAt: note.updatedAt,
        });
      }
    }

    return output;
  }, [matchesCurrentDocument, notes]);
  const pdfAnnotations = useMemo(
    () => [...notePdfAnnotations, ...annotations],
    [annotations, notePdfAnnotations],
  );
  const activeNoteAnnotationId = null;
  const handlePdfTextSelect = useCallback(
    (selection: TextSelectionPayload) => {
      onTextSelect(selection, 'pdf');
    },
    [onTextSelect],
  );
  const handleBlockTextSelect = useCallback(
    (selection: TextSelectionPayload) => {
      onTextSelect(selection, 'blocks');
    },
    [onTextSelect],
  );

  return (
    <div data-tour="linked-reading" className="relative flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div ref={layoutRef} className={stackDualPaneVertically ? 'flex min-h-0 flex-1 flex-col' : 'flex min-h-0 flex-1'}>
          {readingViewMode !== 'blocks-only' ? (
            <section
              className="min-h-0 min-w-0 bg-[var(--pq-bg-secondary)] transition-all duration-300"
              style={
                stackDualPaneVertically
                  ? { height: '50%', width: '100%' }
                  : {
                      width: showDualPane ? `calc(${(leftPaneWidthRatio * 100).toFixed(2)}% - 4px)` : '100%',
                    }
              }
            >
              <PdfViewer
                source={pdfSource}
                pdfData={pdfData}
                scrollPosition={pdfScrollPosition}
                readingHeatmap={pdfReadingHeatmap}
                currentPdfName={currentPdfName}
                defaultSaveDirectory={pdfAnnotationSaveDirectory}
                originalPdfPath={originalPdfPath}
                translating={translating}
                translationProgressCompleted={translationProgressCompleted}
                translationProgressTotal={translationProgressTotal}
                hideToolbar={immersiveReading}
                blocks={blocks}
                activeBlockId={activeBlockId}
                hoveredBlockId={hoveredBlockId}
                activeHighlight={activePdfHighlight}
                highlightScrollSignal={pdfHighlightSignal}
                smoothScroll={smoothScroll}
                active={active}
                enableReadingHeatmap={enablePdfReadingHeatmap}
                softPageShadow={softPageShadow}
                annotations={pdfAnnotations}
                selectedAnnotationId={activeNoteAnnotationId ?? selectedAnnotationId}
                onBlockHover={onPdfBlockHover}
                onBlockSelect={onPdfBlockSelect}
                onAddBlockToNote={onAddBlockToNote}
                blockClickOpensQuickActions={readingViewMode === 'pdf-only'}
                onAnnotationSelect={onSelectAnnotation}
                onTextSelect={handlePdfTextSelect}
                onScrollPositionChange={onPdfScrollPositionChange}
                onReadingHeatmapChange={onPdfReadingHeatmapChange}
                onSaveSuccess={onPdfAnnotationSaveSuccess}
              />
            </section>
          ) : null}

          {showDualPane ? (
            stackDualPaneVertically ? (
              <div className="h-1.5 shrink-0 border-y border-[var(--pq-border)] bg-[var(--pq-surface-2)]" />
            ) : (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label={l('调整阅读分栏', 'Resize reading split')}
                onDoubleClick={onResetLayout}
                onPointerDown={(event) => {
                  event.preventDefault();
                  onStartResize();
                }}
                className="group relative z-20 w-2 shrink-0 cursor-col-resize bg-transparent transition-all duration-200"
              >
                <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--pq-border)] transition-all duration-200 group-hover:w-[3px] group-hover:bg-[var(--pq-accent)]" />
                <div className="absolute left-1/2 top-1/2 h-14 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--pq-border-strong)] transition-all duration-200 group-hover:w-1.5 group-hover:bg-[var(--pq-accent)]" />
              </div>
            )
          ) : null}

          {readingViewMode !== 'pdf-only' ? (
            <section data-tour="block-translation" className="min-h-0 min-w-0 flex-1 bg-[var(--pq-bg-primary)] transition-all duration-300">
              <BlockViewer
                blocks={blocks}
                mineruPath={mineruPath}
                translations={translations}
                translationDisplayMode={translationDisplayMode}
                translationLanguageLabel={props.translationLanguageLabel}
                activeBlockId={activeBlockId}
                hoveredBlockId={hoveredBlockId}
                scrollSignal={blockScrollSignal}
                compactMode={compactReading}
                showBlockMeta={showBlockMeta}
                hidePageDecorations={hidePageDecorationsInBlockView}
                smoothScroll={smoothScroll}
                active={active}
                translationBusy={translating}
                onBlockClick={onBlockClick}
                onAddBlockToNote={onAddBlockToNote}
                onRetranslateBlock={onRetranslateBlock}
                onTranslationDisplayModeChange={props.onTranslationDisplayModeChange}
                onTextSelect={handleBlockTextSelect}
              />
            </section>
          ) : null}
        </div>
      </div>

      <SelectionQuickActions
        selectedExcerpt={selectedExcerpt}
        selectedExcerptTranslation={selectedExcerptTranslation}
        selectedExcerptTranslating={selectedExcerptTranslating}
        selectedExcerptError={selectedExcerptError}
        aiConfigured={aiConfigured}
        autoTranslateSelection={props.autoTranslateSelection}
        onAppendSelectedExcerptToQa={onAppendSelectedExcerptToQa}
        onAddSelectionToNote={onAddSelectionToNote}
        onTranslateSelectedExcerpt={onTranslateSelectedExcerpt}
        onClearSelectedExcerpt={onClearSelectedExcerpt}
      />
    </div>
  );
}

function ReaderWorkspace(props: ReaderWorkspaceProps) {
  const l = useLocaleText();
  const {
    currentDocument,
    selectedSectionTitle,
    currentPdfName,
    currentPdfVariantLabel,
    currentPdfPath,
    availablePdfOptions,
    workspaceStage,
    onStageChange,
    readingViewMode,
    onReadingViewModeChange,
    loading,
    translating,
    translationCancelling,
    error,
    statusMessage,
    activeBlockSummary,
    onOpenMineruJson,
    onCloudParse,
    onTranslateDocument,
    onCancelTranslateDocument,
    onOpenPreferences,
    onCurrentPdfPathChange,
    assistantDetached,
    active,
  } = props;
  const sourceLabel =
    formatReaderDocumentSource(l, currentDocument, selectedSectionTitle);
  const [immersiveReading, setImmersiveReading] = useState(false);
  const floatingAssistantChatProps = {
    sessions: props.qaSessions,
    selectedSessionId: props.selectedQaSessionId,
    messages: props.qaMessages,
    input: props.qaInput,
    loading: props.qaLoading,
    error: props.qaError,
    hasBlocks: props.blocks.length > 0,
    selectedExcerpt: props.selectedExcerpt,
    attachments: props.qaAttachments,
    qaModelPresets: props.qaModelPresets,
    selectedQaPresetId: props.selectedQaPresetId,
    qaRagEnabled: props.qaRagEnabled,
    qaAnswerRenderMode: props.qaAnswerRenderMode,
    qaReasoningEffort: props.qaReasoningEffort,
    screenshotLoading: props.screenshotLoading,
    runningSessionIds: props.qaRunningSessionIds ?? [],
    onInputChange: props.onQaInputChange,
    onSubmit: props.onQaSubmit,
    onQaPresetChange: props.onQaPresetChange,
    onQaRagEnabledChange: props.onQaRagEnabledChange,
    onQaAnswerRenderModeChange: props.onQaAnswerRenderModeChange,
    onQaReasoningEffortChange: props.onQaReasoningEffortChange,
    onSessionCreate: props.onQaSessionCreate,
    onSessionSelect: props.onQaSessionSelect,
    onSessionDelete: props.onQaSessionDelete,
    onAppendSelectedExcerpt: props.onAppendSelectedExcerptToQa,
    onSelectImageAttachments: props.onSelectImageAttachments,
    onSelectFileAttachments: props.onSelectFileAttachments,
    onCaptureScreenshot: props.onCaptureScreenshot,
    onRemoveAttachment: props.onRemoveAttachment,
    onCitationClick: props.onCitationClick,
    onSaveAssistantMessageAsNote: props.onSaveAssistantMessageAsNote,
  };

  useEffect(() => {
    if (workspaceStage !== 'reading') {
      setImmersiveReading(false);
    }
  }, [workspaceStage]);

  useEffect(() => {
    if (!active || !immersiveReading) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setImmersiveReading(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, immersiveReading]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-bg-primary)]">
      {!immersiveReading ? (
        <ReaderWorkspaceHeader
          sourceLabel={sourceLabel}
          documentTitle={currentDocument.title}
          documentCreators={currentDocument.creators}
          documentYear={currentDocument.year}
          currentPdfName={currentPdfName}
          currentPdfVariantLabel={currentPdfVariantLabel}
          currentPdfPath={currentPdfPath}
          availablePdfOptions={availablePdfOptions}
          workspaceStage={workspaceStage}
          readingViewMode={readingViewMode}
          loading={loading}
          translating={translating}
          translationCancelling={translationCancelling}
          onStageChange={onStageChange}
          onReadingViewModeChange={onReadingViewModeChange}
          onCurrentPdfPathChange={onCurrentPdfPathChange}
          onOpenMineruJson={onOpenMineruJson}
          onCloudParse={onCloudParse}
          onTranslateDocument={onTranslateDocument}
          onCancelTranslateDocument={onCancelTranslateDocument}
          onOpenPreferences={onOpenPreferences}
          onEnterImmersive={() => setImmersiveReading(true)}
        />
      ) : null}

      {error ? (
        <div className="border-b border-rose-500/25 bg-[var(--pq-error-bg)] px-4 py-2.5 text-sm text-[var(--pq-error)] sm:px-6">
          {error}
        </div>
      ) : null}

      {workspaceStage === 'overview' ? (
        <ReaderWorkspaceOverview
          currentDocument={props.currentDocument}
          selectedSectionTitle={props.selectedSectionTitle}
          currentPdfName={props.currentPdfName}
          currentJsonName={props.currentJsonName}
          loading={props.loading}
          translating={props.translating}
          translationCancelling={props.translationCancelling}
          blocks={props.blocks}
          translationProgressCompleted={props.translationProgressCompleted}
          translationProgressTotal={props.translationProgressTotal}
          paperSummary={props.paperSummary}
          paperSummaryLoading={props.paperSummaryLoading}
          paperSummaryError={props.paperSummaryError}
          onGenerateSummary={props.onGenerateSummary}
          onEnterReading={() => props.onStageChange('reading')}
          onOpenMineruJson={props.onOpenMineruJson}
          onCloudParse={props.onCloudParse}
          onTranslateDocument={props.onTranslateDocument}
          onCancelTranslateDocument={props.onCancelTranslateDocument}
          aiConfigured={props.aiConfigured}
        />
      ) : (
        <ReadingStage {...props} immersiveReading={immersiveReading} />
      )}

      {immersiveReading ? (
        <button
          type="button"
          onClick={() => setImmersiveReading(false)}
          className="pq-button fixed bottom-12 right-5 z-[120] h-9 px-3.5 text-xs shadow-[var(--pq-shadow-dialog)] backdrop-blur-xl sm:text-sm"
          title={l('退出沉浸', 'Exit Immersive')}
          aria-label={l('退出沉浸', 'Exit Immersive')}
        >
          <Minimize2 className="h-4 w-4" strokeWidth={1.8} />
          {l('退出沉浸', 'Exit')}
        </button>
      ) : null}

      {assistantDetached ? (
        <FloatingAssistantPanel
          title={currentDocument.title}
          onAttachAssistant={props.onAttachAssistant}
          chatProps={floatingAssistantChatProps}
        />
      ) : null}

      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--pq-border)] bg-[var(--pq-surface-1)]/90 px-4 py-2 text-[11.5px] text-[var(--pq-text-muted)] backdrop-blur-xl sm:px-5">
        <div className="min-w-0 truncate">
          {loading || translating ? statusMessage || l('正在处理中...', 'Processing...') : statusMessage}
        </div>
        <div className="hidden shrink-0 items-center gap-4 lg:flex text-[var(--pq-text-faint)]">
          <span>{activeBlockSummary}</span>
          <span>{l('单击预览，双击进入阅读', 'Single-click to preview, double-click to read')}</span>
          <span>Ctrl + {l('滚轮缩放', 'Scroll to zoom')}</span>
        </div>
      </footer>
    </div>
  );
}

export default ReaderWorkspace;

