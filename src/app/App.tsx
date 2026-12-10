import { Component, useEffect, useMemo, useState, type CSSProperties, type ErrorInfo, type ReactNode } from 'react';
import {
  Bot,
  BookOpenCheck,
  FilePlus2,
  GitBranch,
  Library,
  Minus,
  Moon,
  NotebookText,
  PanelLeft,
  PanelRight,
  Search,
  Settings2,
  Square,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react';
import Reader from '../features/reader/Reader';
import AgentWorkspace from '../features/agent/AgentWorkspace';
import NotesWorkspace from '../features/notes/NotesWorkspace';
import ReviewWritingWorkspace from '../features/review/ReviewWritingWorkspace';
import KnowledgeGraphWorkspace from '../features/graph/KnowledgeGraphWorkspace';
import TabBar from '../components/tabs/TabBar';
import {
  emitFocusLibrarySearch,
  emitOpenPreferences,
  emitOpenStandalonePdf,
  emitToggleLibraryInspector,
  emitToggleLibrarySidebar,
  JUMP_TO_NOTE_ANCHOR_EVENT,
  LIBRARY_LAYOUT_STATE_EVENT,
  OPEN_LIBRARY_PAPER_EVENT,
  UI_LANGUAGE_CHANGED_EVENT,
  type LibraryLayoutStateDetail,
} from './appEvents';
import { PAPERQUAY_ICON_URL } from './appIcon';
import { AppLocaleProvider } from '../i18n/uiLanguage';
import { getCurrentWindow } from '../platform/electron/window';
import { useThemeStore } from '../stores/useThemeStore';
import { HOME_TAB_ID, useTabsStore } from '../stores/useTabsStore';

type AppWorkspaceKey = 'library' | 'agent' | 'notes' | 'review' | 'graph';
type UiLanguage = 'zh-CN' | 'en-US';

interface AppWorkspaceItem {
  key: AppWorkspaceKey;
  icon: LucideIcon;
  labelZh: string;
  labelEn: string;
}

const ACTIVE_WORKSPACE_STORAGE_KEY = 'paperquay-active-workspace-v1';
const SETTINGS_STORAGE_KEY = 'paper-reader-settings-v3';

const workspaces: AppWorkspaceItem[] = [
  { key: 'library', icon: Library, labelZh: '文库', labelEn: 'Library' },
  { key: 'agent', icon: Bot, labelZh: 'Agent', labelEn: 'Agent' },
  { key: 'review', icon: BookOpenCheck, labelZh: '综述', labelEn: 'Review' },
  { key: 'graph', icon: GitBranch, labelZh: '图谱', labelEn: 'Graph' },
  { key: 'notes', icon: NotebookText, labelZh: '笔记', labelEn: 'Notes' },
];

interface WorkspaceErrorBoundaryProps {
  children: ReactNode;
  name: string;
  resetKey: string;
}

interface WorkspaceErrorBoundaryState {
  error: Error | null;
}

class WorkspaceErrorBoundary extends Component<WorkspaceErrorBoundaryProps, WorkspaceErrorBoundaryState> {
  state: WorkspaceErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): WorkspaceErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[paperquay] ${this.props.name} workspace crashed`, error, info);
  }

  componentDidUpdate(previousProps: WorkspaceErrorBoundaryProps) {
    if (previousProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="pq-floating-canvas flex h-full min-h-0 items-center justify-center p-6">
          <div className="max-w-xl rounded-[14px] bg-[var(--pq-surface-2)] p-5">
            <div className="text-sm font-semibold text-[var(--pq-text)]">
              {this.props.name} workspace failed to load
            </div>
            <pre className="mt-3 max-h-44 overflow-auto whitespace-pre-wrap rounded-[10px] bg-[var(--pq-surface-1)] p-3 text-xs leading-5 text-[var(--pq-text-muted)]">
              {this.state.error.message}
            </pre>
            <button
              type="button"
              className="pq-button mt-3 h-8 rounded-full px-3.5 text-xs"
              onClick={() => this.setState({ error: null })}
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function loadUiLanguage(): UiLanguage {
  try {
    const rawValue = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    const parsed = rawValue ? JSON.parse(rawValue) : null;
    return parsed?.uiLanguage === 'en-US' ? 'en-US' : 'zh-CN';
  } catch {
    return 'zh-CN';
  }
}

function loadInitialWorkspace(): AppWorkspaceKey {
  const stored = window.localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
  return stored === 'agent' || stored === 'notes' || stored === 'review' || stored === 'graph' ? stored : 'library';
}

function isMacPlatform() {
  const bridgePlatform = window.paperquay?.platform;

  if (bridgePlatform) {
    return bridgePlatform === 'darwin';
  }

  return /Mac|Macintosh/i.test(`${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`);
}

function App() {
  const appWindow = getCurrentWindow();
  const isMac = isMacPlatform();
  const tabs = useTabsStore((state) => state.tabs);
  const activeTabId = useTabsStore((state) => state.activeTabId);
  const closeTab = useTabsStore((state) => state.closeTab);
  const reorderTab = useTabsStore((state) => state.reorderTab);
  const setActiveTab = useTabsStore((state) => state.setActiveTab);
  const openAgentTab = useTabsStore((state) => state.openAgentTab);
  const openNotesTab = useTabsStore((state) => state.openNotesTab);
  const openReviewTab = useTabsStore((state) => state.openReviewTab);
  const openGraphTab = useTabsStore((state) => state.openGraphTab);
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>(loadUiLanguage);
  const [libraryLayout, setLibraryLayout] = useState<LibraryLayoutStateDetail>({
    sidebarOpen: true,
    inspectorOpen: true,
  });
  const { mode: themeMode, setMode: setThemeMode } = useThemeStore();
  const isEnglish = uiLanguage === 'en-US';
  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? tabs[0],
    [activeTabId, tabs],
  );
  const activeWorkspace: AppWorkspaceKey =
    activeTab?.type === 'agent'
      ? 'agent'
      : activeTab?.type === 'review'
        ? 'review'
        : activeTab?.type === 'graph'
          ? 'graph'
          : activeTab?.type === 'notes' || activeTab?.type === 'note'
            ? 'notes'
            : 'library';
  const isLibraryHome = activeWorkspace === 'library' && activeTab?.id === HOME_TAB_ID;

  useEffect(() => {
    window.localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, activeWorkspace);
  }, [activeWorkspace]);

  useEffect(() => {
    const initialWorkspace = loadInitialWorkspace();

    if (initialWorkspace === 'agent') {
      openAgentTab();
      return;
    }

    if (initialWorkspace === 'notes') {
      openNotesTab();
      return;
    }

    if (initialWorkspace === 'review') {
      openReviewTab();
      return;
    }

    if (initialWorkspace === 'graph') {
      openGraphTab();
    }
  }, [openAgentTab, openGraphTab, openNotesTab, openReviewTab]);

  useEffect(() => {
    const handleLanguageChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ language?: UiLanguage }>).detail;
      setUiLanguage(detail?.language === 'en-US' ? 'en-US' : 'zh-CN');
    };

    window.addEventListener(UI_LANGUAGE_CHANGED_EVENT, handleLanguageChanged);
    return () => {
      window.removeEventListener(UI_LANGUAGE_CHANGED_EVENT, handleLanguageChanged);
    };
  }, []);

  useEffect(() => {
    const handleLibraryLayoutState = (event: Event) => {
      const detail = (event as CustomEvent<LibraryLayoutStateDetail>).detail;
      if (detail) {
        setLibraryLayout(detail);
      }
    };

    window.addEventListener(LIBRARY_LAYOUT_STATE_EVENT, handleLibraryLayoutState);
    return () => {
      window.removeEventListener(LIBRARY_LAYOUT_STATE_EVENT, handleLibraryLayoutState);
    };
  }, []);

  const dispatchReaderAction = (action: () => void) => {
    setActiveTab(HOME_TAB_ID);
    window.setTimeout(action, 0);
  };

  const handleOpenStandalonePdf = () => {
    dispatchReaderAction(emitOpenStandalonePdf);
  };

  const handleFocusSearch = () => {
    if (!isLibraryHome) {
      setActiveTab(HOME_TAB_ID);
      window.setTimeout(emitFocusLibrarySearch, 30);
      return;
    }
    emitFocusLibrarySearch();
  };

  const handleToggleSidebar = () => {
    if (!isLibraryHome) {
      setActiveTab(HOME_TAB_ID);
      return;
    }
    emitToggleLibrarySidebar();
  };

  const handleToggleInspector = () => {
    if (!isLibraryHome) {
      setActiveTab(HOME_TAB_ID);
      return;
    }
    emitToggleLibraryInspector();
  };

  const handleOpenWorkspace = (key: AppWorkspaceKey) => {
    if (key === 'library') {
      setActiveTab(HOME_TAB_ID);
      return;
    }
    if (key === 'agent') {
      openAgentTab();
      return;
    }
    if (key === 'review') {
      openReviewTab();
      return;
    }
    if (key === 'graph') {
      openGraphTab();
      return;
    }
    openNotesTab();
  };

  useEffect(() => {
    const handleJumpToReader = () => {
      window.setTimeout(() => {
        const { activeTabId: nextActiveTabId, tabs: nextTabs } = useTabsStore.getState();
        const nextActiveTab = nextTabs.find((tab) => tab.id === nextActiveTabId);

        if (!nextActiveTab || nextActiveTab.type === 'agent' || nextActiveTab.type === 'notes' || nextActiveTab.type === 'note' || nextActiveTab.type === 'review' || nextActiveTab.type === 'graph') {
          setActiveTab(HOME_TAB_ID);
        }
      }, 0);
    };

    window.addEventListener(JUMP_TO_NOTE_ANCHOR_EVENT, handleJumpToReader);
    window.addEventListener(OPEN_LIBRARY_PAPER_EVENT, handleJumpToReader);
    return () => {
      window.removeEventListener(JUMP_TO_NOTE_ANCHOR_EVENT, handleJumpToReader);
      window.removeEventListener(OPEN_LIBRARY_PAPER_EVENT, handleJumpToReader);
    };
  }, [setActiveTab]);

  const handleOpenPreferences = () => {
    emitOpenPreferences();
  };

  const handleCycleThemeMode = () => {
    const nextMode = themeMode === 'light' ? 'dark' : themeMode === 'dark' ? 'system' : 'light';
    setThemeMode(nextMode);
  };

  const handleWindowMinimize = () => {
    void appWindow.minimize().catch(console.error);
  };

  const handleWindowToggleMaximize = () => {
    void appWindow.toggleMaximize().catch(console.error);
  };

  const handleWindowClose = () => {
    void appWindow.close().catch(console.error);
  };

  const themeTitle =
    themeMode === 'light'
      ? isEnglish
        ? 'Light mode'
        : '浅色模式'
      : themeMode === 'dark'
        ? isEnglish
          ? 'Dark mode'
          : '深色模式'
        : isEnglish
          ? 'System theme'
          : '跟随系统';
  const openPdfLabel = isEnglish ? 'Open PDF' : '打开 PDF';
  const settingsLabel = isEnglish ? 'Settings' : '设置';
  const searchLabel = isEnglish ? 'Search library (Ctrl K)' : '搜索文献 (Ctrl K)';
  const sidebarLabel = isEnglish ? 'Toggle sidebar ([)' : '切换侧栏 ([)';
  const inspectorLabel = isEnglish ? 'Toggle inspector (])' : '切换检查器 (])';
  const minimizeWindowLabel = isEnglish ? 'Minimize window' : '最小化窗口';
  const minimizeLabel = isEnglish ? 'Minimize' : '最小化';
  const maximizeWindowLabel = isEnglish ? 'Maximize or restore window' : '最大化或还原窗口';
  const maximizeLabel = isEnglish ? 'Maximize / Restore' : '最大化 / 还原';
  const closeWindowLabel = isEnglish ? 'Close window' : '关闭窗口';
  const closeLabel = isEnglish ? 'Close' : '关闭';
  const shortcutKeyLabel = isMac ? '⌘K' : 'Ctrl K';

  return (
    <AppLocaleProvider value={uiLanguage}>
      <div className="pq-app-shell flex h-screen w-screen flex-col overflow-hidden text-[var(--pq-text)] antialiased">
        <header
          className={[
            'pq-titlebar flex h-[42px] shrink-0 items-center gap-2 pr-0 select-none',
            isMac ? 'pl-[80px]' : 'pl-3',
          ].join(' ')}
        >
          {!isMac ? (
            <div
              className="flex shrink-0 items-center gap-2 pr-1"
              data-window-drag-region
              onDoubleClick={handleWindowToggleMaximize}
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[8px] shadow-[var(--pq-shadow-sm)]">
                <img
                  src={PAPERQUAY_ICON_URL}
                  alt="PaperQuay"
                  className="h-full w-full object-cover"
                  draggable={false}
                />
              </div>
              <span className="hidden truncate text-[13.5px] font-bold tracking-tight text-[var(--pq-text)] sm:inline">
                PaperQuay
              </span>
            </div>
          ) : null}

          <div
            className="flex h-full min-w-0 flex-1 items-center gap-1"
            data-window-drag-region
            onDoubleClick={isMac ? undefined : handleWindowToggleMaximize}
          >
            <div
              className="flex h-full min-w-0 max-w-full items-center"
              style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
            >
              <TabBar
                tabs={tabs}
                activeTabId={activeTabId}
                onSelect={setActiveTab}
                onClose={closeTab}
                onReorder={reorderTab}
              />
            </div>
            <div className="min-w-4 flex-1 self-stretch" data-window-drag-region />
          </div>

          <div className="flex h-full shrink-0 items-center gap-1 pr-1 sm:pr-0">
            <button
              type="button"
              onClick={handleFocusSearch}
              className="hidden h-7 cursor-default items-center gap-1.5 rounded-full px-2.5 text-[11.5px] text-[var(--pq-text-muted)] transition-all duration-[180ms] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)] md:inline-flex"
              title={searchLabel}
              aria-label={searchLabel}
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.9} />
              <span className="rounded-full bg-[var(--pq-surface-1)]/80 px-1.5 py-0.5 text-[10px] font-medium text-[var(--pq-text-faint)] shadow-[var(--pq-shadow-sm)]">
                {shortcutKeyLabel}
              </span>
            </button>

            {isLibraryHome ? (
              <>
                <button
                  type="button"
                  onClick={handleToggleSidebar}
                  aria-pressed={libraryLayout.sidebarOpen}
                  className={[
                    'pq-icon-button h-7 w-7 cursor-default',
                    libraryLayout.sidebarOpen ? 'text-[var(--pq-text)]' : 'text-[var(--pq-text-faint)]',
                  ].join(' ')}
                  title={sidebarLabel}
                  aria-label={sidebarLabel}
                >
                  <PanelLeft className="h-[15px] w-[15px]" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={handleToggleInspector}
                  aria-pressed={libraryLayout.inspectorOpen}
                  className={[
                    'pq-icon-button h-7 w-7 cursor-default',
                    libraryLayout.inspectorOpen ? 'text-[var(--pq-text)]' : 'text-[var(--pq-text-faint)]',
                  ].join(' ')}
                  title={inspectorLabel}
                  aria-label={inspectorLabel}
                >
                  <PanelRight className="h-[15px] w-[15px]" strokeWidth={1.8} />
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={handleCycleThemeMode}
              className="pq-icon-button h-7 w-7 cursor-default"
              title={themeTitle}
              aria-label={themeTitle}
            >
              {themeMode === 'dark' ? (
                <Moon className="h-[15px] w-[15px]" strokeWidth={1.8} />
              ) : (
                <Sun className="h-[15px] w-[15px]" strokeWidth={1.8} />
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenStandalonePdf}
              data-tour="open-pdf"
              className="pq-icon-button hidden h-7 w-7 cursor-default sm:inline-flex"
              title={openPdfLabel}
              aria-label={openPdfLabel}
            >
              <FilePlus2 className="h-[15px] w-[15px]" strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={handleOpenPreferences}
              data-tour="settings"
              className="pq-icon-button h-7 w-7 cursor-default"
              title={settingsLabel}
              aria-label={settingsLabel}
            >
              <Settings2 className="h-[15px] w-[15px]" strokeWidth={1.8} />
            </button>

            {!isMac ? (
              <div className="ml-1 flex h-full items-center">
                <button
                  type="button"
                  onClick={handleWindowMinimize}
                  className="inline-flex h-full w-9 cursor-default items-center justify-center text-[var(--pq-text-muted)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]"
                  aria-label={minimizeWindowLabel}
                  title={minimizeLabel}
                >
                  <Minus className="h-3.5 w-3.5" strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  onClick={handleWindowToggleMaximize}
                  className="inline-flex h-full w-9 cursor-default items-center justify-center text-[var(--pq-text-muted)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]"
                  aria-label={maximizeWindowLabel}
                  title={maximizeLabel}
                >
                  <Square className="h-3 w-3" strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  onClick={handleWindowClose}
                  className="inline-flex h-full w-9 cursor-default items-center justify-center text-[var(--pq-text-muted)] transition hover:bg-[#e81123] hover:text-white"
                  aria-label={closeWindowLabel}
                  title={closeLabel}
                >
                  <X className="h-4 w-4" strokeWidth={1.9} />
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col-reverse overflow-hidden sm:flex-row">
          <aside className="pq-app-rail z-10 flex h-13 shrink-0 flex-row items-center justify-around px-2 py-1 select-none sm:h-auto sm:w-[58px] sm:flex-col sm:justify-start sm:px-1.5 sm:py-1.5">
            <nav className="flex w-full flex-row items-center justify-around gap-1 sm:flex-col sm:justify-start sm:gap-1.5">
              {workspaces.map((workspace) => {
                const Icon = workspace.icon;
                const active = workspace.key === activeWorkspace;
                const label = isEnglish ? workspace.labelEn : workspace.labelZh;

                return (
                  <button
                    key={workspace.key}
                    type="button"
                    data-tour={`workspace-${workspace.key}`}
                    onClick={() => handleOpenWorkspace(workspace.key)}
                    title={label}
                    aria-label={label}
                    aria-current={active ? 'page' : undefined}
                    className={[
                      'group relative flex h-10 w-12 cursor-default flex-col items-center justify-center gap-0.5 rounded-[12px] transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] sm:h-11 sm:w-full',
                      active
                        ? 'bg-[var(--pq-surface-1)] text-[var(--pq-accent)] shadow-[var(--pq-shadow-sm)]'
                        : 'text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                    ].join(' ')}
                  >
                    <Icon
                      className="h-[17px] w-[17px] transition-transform duration-[180ms] group-hover:scale-105"
                      strokeWidth={active ? 2.1 : 1.8}
                    />
                    <span className="text-[10px] font-medium leading-none tracking-tight">
                      {label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
            <div className="h-full min-h-0 overflow-hidden" hidden={activeWorkspace !== 'library'}>
              <WorkspaceErrorBoundary name="Library" resetKey={activeWorkspace}>
                <Reader workspaceActive={activeWorkspace === 'library'} />
              </WorkspaceErrorBoundary>
            </div>

            <div className="h-full min-h-0 overflow-hidden px-2 pb-2.5 pt-0.5 sm:pl-0.5 sm:pr-2.5" hidden={activeWorkspace !== 'agent'}>
              <WorkspaceErrorBoundary name="Agent" resetKey={activeWorkspace}>
                <AgentWorkspace />
              </WorkspaceErrorBoundary>
            </div>

            <div className="h-full min-h-0 overflow-hidden px-2 pb-2.5 pt-0.5 sm:pl-0.5 sm:pr-2.5" hidden={activeWorkspace !== 'notes'}>
              <WorkspaceErrorBoundary name="Notes" resetKey={activeWorkspace}>
                <NotesWorkspace />
              </WorkspaceErrorBoundary>
            </div>

            <div className="h-full min-h-0 overflow-hidden px-2 pb-2.5 pt-0.5 sm:pl-0.5 sm:pr-2.5" hidden={activeWorkspace !== 'review'}>
              <WorkspaceErrorBoundary name="Review" resetKey={activeWorkspace}>
                <ReviewWritingWorkspace />
              </WorkspaceErrorBoundary>
            </div>

            <div className="h-full min-h-0 overflow-hidden px-2 pb-2.5 pt-0.5 sm:pl-0.5 sm:pr-2.5" hidden={activeWorkspace !== 'graph'}>
              <WorkspaceErrorBoundary name="Graph" resetKey={activeWorkspace}>
                <KnowledgeGraphWorkspace />
              </WorkspaceErrorBoundary>
            </div>
          </main>
        </div>
      </div>
    </AppLocaleProvider>
  );
}

export default App;
