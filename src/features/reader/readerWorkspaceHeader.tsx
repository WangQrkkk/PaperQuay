import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  CircleStop,
  Columns2,
  FileJson,
  FileText,
  Languages,
  Maximize2,
  MoreHorizontal,
  Settings2,
  Sparkles,
} from 'lucide-react';
import { useLocaleText } from '../../i18n/uiLanguage';
import type { ReaderViewMode, WorkspaceStage } from '../../types/reader';
import { cn } from '../../utils/cn';
import { WORKSPACE_HEADER_COLLAPSED_STORAGE_KEY, loadStoredBoolean } from './readerWorkspaceShared';

interface PdfOption {
  path: string;
  label: string;
}

export interface ReaderWorkspaceHeaderProps {
  sourceLabel: string;
  documentTitle: string;
  documentCreators: string;
  documentYear: string;
  currentPdfName: string;
  currentPdfVariantLabel: string;
  currentPdfPath: string;
  availablePdfOptions: PdfOption[];
  workspaceStage: WorkspaceStage;
  readingViewMode: ReaderViewMode;
  loading: boolean;
  translating: boolean;
  translationCancelling: boolean;
  onStageChange: (stage: WorkspaceStage) => void;
  onReadingViewModeChange: (mode: ReaderViewMode) => void;
  onCurrentPdfPathChange: (path: string) => void;
  onOpenMineruJson: () => void;
  onCloudParse: () => void;
  onTranslateDocument: () => void;
  onCancelTranslateDocument: () => void;
  onOpenPreferences: () => void;
  onEnterImmersive: () => void;
}

function HeaderStageTabs({
  workspaceStage,
  onStageChange,
}: Pick<ReaderWorkspaceHeaderProps, 'workspaceStage' | 'onStageChange'>) {
  const l = useLocaleText();

  return (
    <div className="inline-flex shrink-0 whitespace-nowrap rounded-xl border border-[var(--pq-border)] bg-[var(--pq-surface-2)] p-0.5">
      {[
        {
          key: 'overview' as const,
          label: l('概览', 'Overview'),
          icon: <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />,
        },
        {
          key: 'reading' as const,
          label: l('阅读', 'Reading'),
          icon: <BookOpen className="h-3.5 w-3.5" strokeWidth={1.9} />,
        },
      ].map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => onStageChange(tab.key)}
          title={tab.label}
          className={cn(
            'inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-[10px] px-2 text-xs font-medium transition-all duration-200 xl:px-3 xl:text-[13px]',
            workspaceStage === tab.key
              ? 'bg-[var(--pq-surface-1)] text-[var(--pq-text)] shadow-[var(--pq-shadow-sm)]'
              : 'text-[var(--pq-text-muted)] hover:text-[var(--pq-text)]',
          )}
        >
          {tab.icon}
          <span className="hidden xl:inline">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

function HeaderReadingModeTabs({
  readingViewMode,
  onReadingViewModeChange,
}: Pick<ReaderWorkspaceHeaderProps, 'readingViewMode' | 'onReadingViewModeChange'>) {
  const l = useLocaleText();

  return (
    <div className="inline-flex shrink-0 whitespace-nowrap rounded-xl border border-[var(--pq-border)] bg-[var(--pq-surface-2)] p-0.5">
      {[
        { key: 'pdf-only' as const, label: l('PDF 阅读', 'PDF Only') },
        { key: 'dual-pane' as const, label: l('双栏对照', 'Dual Pane') },
        { key: 'blocks-only' as const, label: l('仅解析文本', 'Parsed Text Only') },
      ].map((mode) => {
        const modeIcon =
          mode.key === 'pdf-only' ? (
            <FileText className="h-3.5 w-3.5" strokeWidth={1.9} />
          ) : (
            mode.key === 'blocks-only'
              ? <FileJson className="h-3.5 w-3.5" strokeWidth={1.9} />
              : <Columns2 className="h-3.5 w-3.5" strokeWidth={1.9} />
          );
        const shortLabel = mode.key === 'pdf-only' ? 'PDF' : mode.key === 'blocks-only' ? l('文本', 'Text') : l('\u53cc\u680f', 'Dual');

        return (
          <button
            key={mode.key}
            type="button"
            onClick={() => onReadingViewModeChange(mode.key)}
            title={mode.label}
            aria-label={mode.label}
            aria-pressed={readingViewMode === mode.key}
            className={cn(
              'inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-[10px] px-2 text-xs font-medium transition-all duration-200 2xl:px-3 2xl:text-[13px]',
              readingViewMode === mode.key
                ? 'bg-[var(--pq-surface-1)] text-[var(--pq-text)] shadow-[var(--pq-shadow-sm)]'
                : 'text-[var(--pq-text-muted)] hover:text-[var(--pq-text)]',
            )}
          >
            {modeIcon}
            <span className="hidden xl:inline 2xl:hidden">{shortLabel}</span>
            <span className="hidden 2xl:inline">{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function HeaderPdfVersionControl({
  currentPdfVariantLabel,
  currentPdfPath,
  availablePdfOptions,
  onCurrentPdfPathChange,
}: Pick<
  ReaderWorkspaceHeaderProps,
  'currentPdfVariantLabel' | 'currentPdfPath' | 'availablePdfOptions' | 'onCurrentPdfPathChange'
>) {
  const l = useLocaleText();
  const selectedPdfOption =
    availablePdfOptions.find((option) => option.path === currentPdfPath) ??
    availablePdfOptions[0] ??
    null;

  if (availablePdfOptions.length > 1) {
    return (
      <label className="pq-input flex h-9 min-w-[120px] max-w-[220px] items-center gap-2 px-2.5 text-xs text-[var(--pq-text-muted)] 2xl:min-w-[200px] 2xl:max-w-[340px]">
        <span className="hidden shrink-0 text-[11px] font-medium text-[var(--pq-text-faint)] 2xl:inline">
          {l('PDF 版本', 'PDF Version')}
        </span>
        <div className="relative min-w-0 flex-1">
          <select
            value={currentPdfPath || availablePdfOptions[0]?.path || ''}
            onChange={(event) => onCurrentPdfPathChange(event.target.value)}
            title={selectedPdfOption?.label || ''}
            className="block w-full min-w-0 appearance-none truncate bg-transparent pr-6 text-xs leading-5 text-[var(--pq-text)] outline-none sm:text-[13px]"
          >
            {availablePdfOptions.map((option) => (
              <option key={option.path} value={option.path}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--pq-text-faint)]"
            strokeWidth={1.8}
          />
        </div>
      </label>
    );
  }

  if (!currentPdfVariantLabel) {
    return null;
  }

  return (
    <div className="pq-chip hidden h-8 px-2.5 text-xs font-medium sm:inline-flex">
      {currentPdfVariantLabel}
    </div>
  );
}

function HeaderToolsMenu({
  loading,
  translating,
  translationCancelling,
  onOpenMineruJson,
  onCloudParse,
  onTranslateDocument,
  onCancelTranslateDocument,
  onOpenPreferences,
}: Pick<
  ReaderWorkspaceHeaderProps,
  | 'loading'
  | 'translating'
  | 'translationCancelling'
  | 'onOpenMineruJson'
  | 'onCloudParse'
  | 'onTranslateDocument'
  | 'onCancelTranslateDocument'
  | 'onOpenPreferences'
>) {
  const l = useLocaleText();
  const [toolbarOpen, setToolbarOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updateMenuPosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();

    if (!rect) {
      return;
    }

    const menuWidth = 224;
    const estimatedMenuHeight = 196;
    const margin = 12;
    const gap = 8;
    const left = Math.min(
      Math.max(margin, rect.right - menuWidth),
      Math.max(margin, window.innerWidth - menuWidth - margin),
    );
    const belowTop = rect.bottom + gap;
    const top = belowTop + estimatedMenuHeight <= window.innerHeight - margin
      ? belowTop
      : Math.max(margin, rect.top - estimatedMenuHeight - gap);

    setMenuStyle({ left, top });
  }, []);

  useEffect(() => {
    if (!toolbarOpen) {
      return undefined;
    }

    updateMenuPosition();

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;

      if (
        target instanceof Node &&
        (buttonRef.current?.contains(target) || menuRef.current?.contains(target))
      ) {
        return;
      }

      setToolbarOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setToolbarOpen(false);
      }
    };

    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [toolbarOpen, updateMenuPosition]);

  const menu = toolbarOpen ? (
    <div
      ref={menuRef}
      className="fixed z-[10000] w-56 rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-surface-1)] p-1.5 shadow-[var(--pq-shadow-dialog)] backdrop-blur-xl"
      style={menuStyle}
    >
      {[
        {
          label: l('打开 JSON', 'Open JSON'),
          icon: <FileJson className="h-4 w-4" strokeWidth={1.8} />,
          onClick: onOpenMineruJson,
          disabled: loading,
          tone: 'default',
        },
        {
          label: l('MinerU 解析', 'MinerU Parse'),
          icon: <Sparkles className="h-4 w-4" strokeWidth={1.8} />,
          onClick: onCloudParse,
          disabled: loading,
          tone: 'default',
        },
        {
          label: translating
            ? translationCancelling
              ? l('取消中...', 'Cancelling...')
              : l('取消翻译', 'Cancel Translation')
            : l('翻译全文', 'Translate Document'),
          icon: translating
            ? <CircleStop className="h-4 w-4" strokeWidth={1.8} />
            : <Languages className="h-4 w-4" strokeWidth={1.8} />,
          onClick: translating ? onCancelTranslateDocument : onTranslateDocument,
          disabled: loading || translationCancelling,
          tone: translating ? 'danger' : 'default',
        },
        {
          label: l('偏好设置', 'Preferences'),
          icon: <Settings2 className="h-4 w-4" strokeWidth={1.8} />,
          onClick: onOpenPreferences,
          disabled: false,
          tone: 'default',
        },
      ].map((action) => (
        <button
          key={action.label}
          type="button"
          onClick={() => {
            setToolbarOpen(false);
            action.onClick();
          }}
          disabled={action.disabled}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-[var(--pq-radius-sm)] px-3 py-2 text-sm transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50',
            action.tone === 'danger'
              ? 'text-[var(--pq-error)] hover:bg-[var(--pq-error-bg)]'
              : 'text-[var(--pq-text-secondary)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
          )}
        >
          {action.icon}
          <span>{action.label}</span>
        </button>
      ))}
    </div>
  ) : null;

  return (
    <div data-tour="reader-tools" className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setToolbarOpen((current) => !current)}
        className="pq-button h-9 min-w-9 px-2 text-xs 2xl:px-3"
        title={l('工具', 'Tools')}
      >
        <MoreHorizontal className="h-4 w-4" strokeWidth={1.8} />
        <span className="hidden 2xl:inline">{l('工具', 'Tools')}</span>
        <ChevronDown className="hidden h-3.5 w-3.5 2xl:block" strokeWidth={1.8} />
      </button>

      {typeof document === 'undefined' || !menu ? null : createPortal(menu, document.body)}
    </div>
  );
}

export function ReaderWorkspaceHeader({
  sourceLabel,
  documentTitle,
  documentCreators,
  documentYear,
  currentPdfName,
  currentPdfVariantLabel,
  currentPdfPath,
  availablePdfOptions,
  workspaceStage,
  readingViewMode,
  loading,
  translating,
  translationCancelling,
  onStageChange,
  onReadingViewModeChange,
  onCurrentPdfPathChange,
  onOpenMineruJson,
  onCloudParse,
  onTranslateDocument,
  onCancelTranslateDocument,
  onOpenPreferences,
  onEnterImmersive,
}: ReaderWorkspaceHeaderProps) {
  const l = useLocaleText();
  const [headerCollapsed, setHeaderCollapsed] = useState(() =>
    loadStoredBoolean(WORKSPACE_HEADER_COLLAPSED_STORAGE_KEY, false),
  );

  useEffect(() => {
    localStorage.setItem(WORKSPACE_HEADER_COLLAPSED_STORAGE_KEY, String(headerCollapsed));
  }, [headerCollapsed]);

  return (
    <div
      className={cn(
        'pq-reader-header-container relative z-20 overflow-visible border-b border-[var(--pq-border)] bg-[var(--pq-surface-1)]/90 backdrop-blur-xl transition-all duration-200',
        headerCollapsed ? 'px-3 py-1.5 sm:px-4' : 'px-3 py-2.5 sm:px-4 xl:px-5',
      )}
    >
      <div
        className={cn(
          'pq-reader-header-grid grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2.5 xl:grid-cols-[minmax(0,1fr)_auto_auto]',
          headerCollapsed ? 'items-center' : 'items-center',
        )}
      >
        <div className="min-w-0">
          {!headerCollapsed ? (
            <div className="truncate text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--pq-text-faint)]">
              {sourceLabel}
            </div>
          ) : null}
          <div
            className={cn(
              'truncate font-semibold tracking-tight text-[var(--pq-text)] transition-all duration-200',
              headerCollapsed ? 'text-sm sm:text-[15px]' : 'mt-0.5 text-base sm:text-lg 2xl:text-xl',
            )}
            title={documentTitle}
          >
            {documentTitle}
          </div>
          {!headerCollapsed ? (
            <div className="mt-0.5 flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap text-xs text-[var(--pq-text-muted)] sm:text-[13px]">
              <span className="truncate">{documentCreators || l('未知作者', 'Unknown Author')}</span>
              {documentYear ? <span className="shrink-0">· {documentYear}</span> : null}
              {currentPdfName ? <span className="hidden truncate md:inline">· {currentPdfName}</span> : null}
            </div>
          ) : null}
        </div>

        <div className="pq-reader-header-controls flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 xl:contents">
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <HeaderStageTabs
              workspaceStage={workspaceStage}
              onStageChange={onStageChange}
            />

            {workspaceStage === 'reading' ? (
              <HeaderReadingModeTabs
                readingViewMode={readingViewMode}
                onReadingViewModeChange={onReadingViewModeChange}
              />
            ) : null}
          </div>

          <div className="flex shrink-0 flex-nowrap items-center justify-end gap-1.5 sm:gap-2">
            {workspaceStage === 'reading' ? (
              <HeaderPdfVersionControl
                currentPdfVariantLabel={currentPdfVariantLabel}
                currentPdfPath={currentPdfPath}
                availablePdfOptions={availablePdfOptions}
                onCurrentPdfPathChange={onCurrentPdfPathChange}
              />
            ) : null}

            {workspaceStage === 'reading' ? (
              <button
                type="button"
                onClick={onEnterImmersive}
                className="pq-button h-9 min-w-9 px-2 text-xs 2xl:px-3"
                title={l('沉浸阅读', 'Immersive Reading')}
                aria-label={l('沉浸阅读', 'Immersive Reading')}
              >
                <Maximize2 className="h-4 w-4" strokeWidth={1.8} />
                <span className="hidden 2xl:inline">{l('沉浸', 'Immersive')}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setHeaderCollapsed((current) => !current)}
              className="pq-button h-9 min-w-9 px-2 text-xs 2xl:px-3"
              title={headerCollapsed ? l('展开状态栏', 'Expand Header') : l('收起状态栏', 'Collapse Header')}
            >
              {headerCollapsed ? (
                <ChevronDown className="h-4 w-4" strokeWidth={1.8} />
              ) : (
                <ChevronUp className="h-4 w-4" strokeWidth={1.8} />
              )}
              <span className="hidden 2xl:inline">
                {headerCollapsed ? l('展开', 'Expand') : l('收起', 'Collapse')}
              </span>
            </button>

            <HeaderToolsMenu
              loading={loading}
              translating={translating}
              translationCancelling={translationCancelling}
              onOpenMineruJson={onOpenMineruJson}
              onCloudParse={onCloudParse}
              onTranslateDocument={onTranslateDocument}
              onCancelTranslateDocument={onCancelTranslateDocument}
              onOpenPreferences={onOpenPreferences}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
