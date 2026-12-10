import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Star, Tag, Trash2 } from 'lucide-react';
import {
  emitLibraryLayoutState,
  FOCUS_LIBRARY_SEARCH_EVENT,
  TOGGLE_LIBRARY_INSPECTOR_EVENT,
  TOGGLE_LIBRARY_SIDEBAR_EVENT,
} from '../../app/appEvents';
import { useContainerWidth } from '../../hooks/useContainerWidth';
import { useLocaleText } from '../../i18n/uiLanguage';
import { localPathExists } from '../../services/desktop';
import { lookupLiteratureMetadata } from '../../services/metadata';
import { extractLocalPdfMetadataPreview } from '../../services/pdfMetadata';
import {
  assignPaperToLibraryCategory,
  createLibraryCategory,
  deleteLibraryPaper,
  deleteLibraryCategory,
  getLibrarySettings,
  importPdfsToLibrary,
  initializeLiteratureLibrary,
  listLibraryCategories,
  listLibraryTags,
  listLibraryPapers,
  moveLibraryCategory,
  reorderLibraryPapers,
  selectLibraryPdfFiles,
  updateLibraryPaper,
  updateLibraryCategory,
  updateLibrarySettings,
} from '../../services/library';
import {
  detectLocalZoteroDataDir,
  listLocalZoteroCollectionItems,
  listLocalZoteroCollections,
  listLocalZoteroLibraryItems,
} from '../../services/zotero';
import type {
  LibrarySettings,
  LiteratureCategory,
  LiteraturePaper,
  LiteraturePaperTaskState,
  LiteratureTag,
  ListPapersRequest,
  UpdatePaperRequest,
} from '../../types/library';
import type {
  ZoteroCollection,
  ZoteroLibraryItem,
} from '../../types/reader';
import { getFileNameFromPath } from '../../utils/text';
import ImportConfirmationDialog from './components/ImportConfirmationDialog';
import LibraryConfirmDialog from './components/LibraryConfirmDialog';
import LibraryTextInputDialog from './components/LibraryTextInputDialog';
import {
  mergeLocalPdfMetadataIntoDraft,
  mergeRemoteMetadataIntoDraft,
  titleFromPdfPath,
} from './importMetadata';
import type { ImportDraftItem } from './importTypes';
import LiteratureCategorySidebar from './components/LiteratureCategorySidebar';
import LiteraturePaperDetails from './components/LiteraturePaperDetails';
import LiteraturePaperList, {
  type LiteraturePaperListStatus,
  type TitleDisplayMode,
} from './components/LiteraturePaperList';
import { flattenCategories, paperPdfPath } from './literatureUi';
import {
  filterZoteroItemsOutsideCollections,
  uniqueZoteroItems,
} from './zoteroImport';
import {
  emitLibrarySettingsUpdated,
  LIBRARY_METADATA_ENRICH_REQUEST_EVENT,
  LIBRARY_SETTINGS_UPDATED_EVENT,
  ZOTERO_IMPORT_REQUEST_EVENT,
  type LibrarySettingsUpdatedEventDetail,
  type ZoteroImportRequestEventDetail,
} from './libraryEvents';
import { useDesktopPdfDrop } from './useDesktopPdfDrop';
import {
  categorySignature,
  clampDetailsPanelWidth,
  clampFloatingMenuPosition,
  DETAILS_PANEL_DEFAULT_WIDTH,
  DETAILS_PANEL_WIDTH_STORAGE_KEY,
  CATEGORY_SIDEBAR_DEFAULT_WIDTH,
  CATEGORY_SIDEBAR_WIDTH_STORAGE_KEY,
  applyPaperMineruStatusUpdate,
  applyPaperSummaryStatusUpdate,
  buildImportDraftsFromPdfPaths,
  buildInitialPaperStatuses,
  clampCategorySidebarWidth,
  filterDemoPapers,
  hasMineruOutputForPaper,
  markPaperStatusesCheckingMineru,
  metadataFromDraft,
  metadataFromZoteroItem,
  metadataUpdateForPaper,
  reorderPaperList,
  resolveSelectedPaperId,
  type LiteratureLibraryDemoState,
} from './literatureLibraryUtils';

interface LiteratureLibraryViewProps {
  active?: boolean;
  onOpenPaper: (paper: LiteraturePaper) => void;
  mineruCacheDir?: string;
  autoLoadSiblingJson?: boolean;
  showReadingHeatmap?: boolean;
  demoLibrary?: LiteratureLibraryDemoState | null;
  paperActionStates?: Record<string, LiteraturePaperTaskState | null | undefined>;
  autoTranslateImportedTitles?: boolean;
  onRunMineruParse?: (paper: LiteraturePaper) => void;
  onTranslatePaper?: (paper: LiteraturePaper) => void;
  onTranslateTitle?: (title: string) => Promise<string>;
  onTranslateTitlesBatch?: (items: Array<{ paperId: string; title: string }>) => Promise<Record<string, string>>;
  onGenerateSummary?: (paper: LiteraturePaper) => void;
}

interface NativeSummaryUpdatedEventDetail {
  paperId: string;
  aiSummary: string | null;
}

interface NativeMineruStatusUpdatedEventDetail {
  paperId: string;
  mineruParsed: boolean;
}

interface PaperContextMenuState {
  paper: LiteraturePaper;
  x: number;
  y: number;
}

interface MetadataDialogState {
  paper: LiteraturePaper;
  title: string;
  doi: string;
}

function buildManualMetadataUpdateRequest(
  paper: LiteraturePaper,
  metadata: Awaited<ReturnType<typeof lookupLiteratureMetadata>>,
  draft: Pick<MetadataDialogState, 'title' | 'doi'>,
): UpdatePaperRequest | null {
  const request: UpdatePaperRequest = {
    paperId: paper.id,
  };
  let changed = false;
  const assignString = (
    key: 'title' | 'year' | 'publication' | 'doi' | 'url' | 'abstractText',
    currentValue: string | null,
    nextValue: string | null | undefined,
  ) => {
    const normalized = nextValue?.trim();

    if (!normalized || normalized === currentValue?.trim()) {
      return;
    }

    request[key] = normalized;
    changed = true;
  };

  assignString('title', paper.title, metadata?.title || draft.title);
  assignString('doi', paper.doi, metadata?.doi || draft.doi);

  if (metadata) {
    assignString('year', paper.year, metadata.year);
    assignString('publication', paper.publication, metadata.publication);
    assignString('url', paper.url, metadata.url);
    assignString('abstractText', paper.abstractText, metadata.abstractText);

    const nextAuthors = metadata.authors.map((author) => author.trim()).filter(Boolean);

    if (nextAuthors.length > 0) {
      const currentAuthors = paper.authors.map((author) => author.name.trim()).filter(Boolean);

      if (nextAuthors.join('\n').toLocaleLowerCase() !== currentAuthors.join('\n').toLocaleLowerCase()) {
        request.authors = nextAuthors;
        changed = true;
      }
    }
  }

  return changed ? request : null;
}

type CategoryNameDialogState =
  | { mode: 'create'; parentCategory: LiteratureCategory | null }
  | { mode: 'rename'; category: LiteratureCategory };

type LibraryConfirmDialogState =
  | { kind: 'delete-category'; category: LiteratureCategory }
  | { kind: 'delete-paper'; paper: LiteraturePaper; deleteFiles: boolean };

type LiteraturePaperSortBy = NonNullable<ListPapersRequest['sortBy']>;
type LiteraturePaperSortDirection = NonNullable<ListPapersRequest['sortDirection']>;

const PAPER_SORT_STORAGE_KEY = 'paperquay-literature-paper-sort-v1';
const TITLE_DISPLAY_STORAGE_KEY = 'paperquay-literature-title-display-v1';

function uniqueLiteratureTags(papers: LiteraturePaper[]): LiteratureTag[] {
  const tags = new Map<string, LiteratureTag>();
  for (const paper of papers) {
    for (const tag of paper.tags) {
      if (!tags.has(tag.id)) tags.set(tag.id, tag);
    }
  }
  return [...tags.values()].sort((left, right) => left.name.localeCompare(right.name));
}

const PAPER_SORT_FIELDS: LiteraturePaperSortBy[] = [
  'manual',
  'title',
  'year',
  'author',
  'importedAt',
  'updatedAt',
  'lastReadAt',
];

function loadPaperSortState(): {
  sortBy: LiteraturePaperSortBy;
  sortDirection: LiteraturePaperSortDirection;
} {
  try {
    const parsed = JSON.parse(localStorage.getItem(PAPER_SORT_STORAGE_KEY) ?? '{}') as Partial<{
      sortBy: LiteraturePaperSortBy;
      sortDirection: LiteraturePaperSortDirection;
    }>;

    return {
      sortBy: parsed.sortBy && PAPER_SORT_FIELDS.includes(parsed.sortBy) ? parsed.sortBy : 'manual',
      sortDirection: parsed.sortDirection === 'desc' ? 'desc' : 'asc',
    };
  } catch {
    return { sortBy: 'manual', sortDirection: 'asc' };
  }
}

export default function LiteratureLibraryView({
  active = true,
  onOpenPaper,
  mineruCacheDir = '',
  autoLoadSiblingJson = true,
  showReadingHeatmap = true,
  demoLibrary = null,
  paperActionStates = {},
  autoTranslateImportedTitles = true,
  onRunMineruParse,
  onTranslatePaper,
  onTranslateTitle,
  onTranslateTitlesBatch,
  onGenerateSummary,
}: LiteratureLibraryViewProps) {
  const l = useLocaleText();
  const demoMode = Boolean(demoLibrary);
  const [settings, setSettings] = useState<LibrarySettings | null>(null);
  const [categories, setCategories] = useState<LiteratureCategory[]>([]);
  const [tags, setTags] = useState<LiteratureTag[]>([]);
  const [papers, setPapers] = useState<LiteraturePaper[]>([]);
  const [paperStatuses, setPaperStatuses] = useState<Record<string, LiteraturePaperListStatus>>({});
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [titleDisplayMode, setTitleDisplayMode] = useState<TitleDisplayMode>(() => {
    try {
      const stored = localStorage.getItem(TITLE_DISPLAY_STORAGE_KEY);
      if (stored === 'translated' || stored === 'bilingual' || stored === 'original') {
        return stored;
      }
      return 'original';
    } catch {
      return 'original';
    }
  });
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [copiedPath, setCopiedPath] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [metadataWorking, setMetadataWorking] = useState(false);
  const [localImportMetadataWorking, setLocalImportMetadataWorking] = useState(false);
  const [bulkMetadataWorking, setBulkMetadataWorking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [importDrafts, setImportDrafts] = useState<ImportDraftItem[]>([]);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [paperSaving, setPaperSaving] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [metadataAttemptedPaths, setMetadataAttemptedPaths] = useState<Set<string>>(
    () => new Set(),
  );
  const [categoryNameDialog, setCategoryNameDialog] =
    useState<CategoryNameDialogState | null>(null);
  const [confirmDialog, setConfirmDialog] =
    useState<LibraryConfirmDialogState | null>(null);
  const [paperContextMenu, setPaperContextMenu] =
    useState<PaperContextMenuState | null>(null);
  const [metadataDialog, setMetadataDialog] = useState<MetadataDialogState | null>(null);
  const [metadataDialogBusy, setMetadataDialogBusy] = useState(false);
  const [paperDragOverCategoryId, setPaperDragOverCategoryId] = useState<string | null>(null);
  const [tagDialogPaper, setTagDialogPaper] = useState<LiteraturePaper | null>(null);
  const [paperSort, setPaperSort] = useState(loadPaperSortState);
  const [categorySidebarWidth, setCategorySidebarWidth] = useState(() => {
    try {
      const raw = Number(localStorage.getItem(CATEGORY_SIDEBAR_WIDTH_STORAGE_KEY));
      return Number.isFinite(raw) && raw > 0 ? clampCategorySidebarWidth(raw) : 220;
    } catch {
      return 220;
    }
  });
  const [categorySidebarResizing, setCategorySidebarResizing] = useState(false);
  const [detailsPanelWidth, setDetailsPanelWidth] = useState(() => {
    try {
      const raw = Number(localStorage.getItem(DETAILS_PANEL_WIDTH_STORAGE_KEY));
      return Number.isFinite(raw) && raw > 0 ? clampDetailsPanelWidth(raw) : 336;
    } catch {
      return 336;
    }
  });
  const [detailsPanelResizing, setDetailsPanelResizing] = useState(false);
  const libraryRootRef = useRef<HTMLDivElement | null>(null);
  const containerWidth = useContainerWidth(libraryRootRef, 1280);
  const isCompactLayout = containerWidth < 760;
  const isWideLayout = containerWidth >= 1080;
  const canShowInlineSidebar = containerWidth >= 860;
  const [sidebarPanelOpen, setSidebarPanelOpen] = useState(true);
  const [categoryDrawerOpen, setCategoryDrawerOpen] = useState(false);
  const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false);
  const [detailsPanelOpen, setDetailsPanelOpen] = useState(true);
  const showInlineCategorySidebar = canShowInlineSidebar && sidebarPanelOpen;
  const categorySidebarResizeStartRef = useRef({
    clientX: 0,
    width: CATEGORY_SIDEBAR_DEFAULT_WIDTH,
  });
  const detailsPanelResizeStartRef = useRef({
    clientX: 0,
    width: DETAILS_PANEL_DEFAULT_WIDTH,
  });
  const effectiveCategoryWidth = useMemo(() => {
    if (!showInlineCategorySidebar) return categorySidebarWidth;
    const cap = containerWidth < 1200 ? 220 : Math.round(containerWidth * 0.22);
    return Math.max(200, Math.min(categorySidebarWidth, Math.max(200, cap)));
  }, [categorySidebarWidth, containerWidth, showInlineCategorySidebar]);
  const showInlineDetailsPanel = isWideLayout && detailsPanelOpen;
  const effectiveDetailsWidth = useMemo(() => {
    if (isWideLayout) {
      const remaining = containerWidth - (showInlineCategorySidebar ? effectiveCategoryWidth : 0) - 380;
      return Math.max(320, Math.min(detailsPanelWidth, Math.max(320, remaining)));
    }
    return Math.min(detailsPanelWidth, 360);
  }, [containerWidth, detailsPanelWidth, effectiveCategoryWidth, isWideLayout, showInlineCategorySidebar]);
  const selectedCategoryIdRef = useRef<string | null>(null);
  const checkedMineruPaperIdsRef = useRef<Set<string>>(new Set());
  const mineruStatusConfigKey = useMemo(
    () => `${mineruCacheDir.trim()}::${autoLoadSiblingJson ? 'auto-sibling' : 'cache-only'}`,
    [autoLoadSiblingJson, mineruCacheDir],
  );
  const mineruStatusConfigKeyRef = useRef(mineruStatusConfigKey);

  const flatCategories = useMemo(() => flattenCategories(categories), [categories]);
  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId],
  );
  const libraryStorageDir = settings?.storageDir ?? '';
  const selectedPaper = useMemo(
    () => papers.find((paper) => paper.id === selectedPaperId) ?? papers[0] ?? null,
    [papers, selectedPaperId],
  );

  const resolveDemoPapers = useCallback(
    (nextCategoryId = selectedCategoryId, nextTagId = selectedTagId) => {
      if (!demoLibrary) {
        return [];
      }

      return filterDemoPapers(demoLibrary, nextCategoryId, searchQuery, nextTagId);
    },
    [demoLibrary, searchQuery, selectedCategoryId, selectedTagId],
  );

  const showDemoLockedMessage = useCallback(() => {
    setStatusMessage(
      l(
        '演示模式不允许修改真实文库。',
        'Demo mode does not allow changes to the real library.',
      ),
    );
  }, [l]);

  const refreshMineruStatusesForPapers = useCallback(
    async (
      targetPapers: LiteraturePaper[],
      shouldCancel: () => boolean = () => false,
    ) => {
      if (demoLibrary || targetPapers.length === 0) {
        return;
      }

      const uniquePapers = Array.from(
        new Map(targetPapers.map((paper) => [paper.id, paper])).values(),
      );
      const uncheckedPapers = uniquePapers.filter(
        (paper) => !checkedMineruPaperIdsRef.current.has(paper.id),
      );
      const uncheckedPaperIds = new Set(uncheckedPapers.map((paper) => paper.id));

      setPaperStatuses((current) =>
        markPaperStatusesCheckingMineru(current, uniquePapers, uncheckedPaperIds),
      );

      if (uncheckedPapers.length === 0) {
        return;
      }

      const entries = await Promise.all(
        uncheckedPapers.map(async (paper): Promise<[string, LiteraturePaperListStatus]> => [
          paper.id,
          {
            mineruParsed: await hasMineruOutputForPaper(
              paper,
              mineruCacheDir,
              autoLoadSiblingJson,
              localPathExists,
              libraryStorageDir,
            ),
            overviewGenerated: Boolean(paper.aiSummary?.trim()),
            checkingMineru: false,
          },
        ]),
      );

      if (shouldCancel()) {
        return;
      }

      for (const [paperId] of entries) {
        checkedMineruPaperIdsRef.current.add(paperId);
      }

      setPaperStatuses((current) => ({
        ...current,
        ...Object.fromEntries(entries),
      }));
    },
    [autoLoadSiblingJson, demoLibrary, libraryStorageDir, mineruCacheDir],
  );

  const refreshPapers = useCallback(
    async (nextCategoryId = selectedCategoryId, nextTagId = selectedTagId) => {
      if (demoLibrary) {
        const nextPapers = resolveDemoPapers(nextCategoryId, nextTagId);

        setPapers(nextPapers);
        setSelectedPaperId((current) => resolveSelectedPaperId(current, nextPapers));
        return;
      }

      const nextPapers = await listLibraryPapers({
        categoryId: nextCategoryId,
        tagId: nextTagId,
        search: searchQuery,
        sortBy: paperSort.sortBy,
        sortDirection: paperSort.sortDirection,
        limit: 500,
      });

      setPapers(nextPapers);
      setSelectedPaperId((current) => resolveSelectedPaperId(current, nextPapers));
    },
    [demoLibrary, paperSort.sortBy, paperSort.sortDirection, resolveDemoPapers, searchQuery, selectedCategoryId, selectedTagId],
  );

  const refreshAll = useCallback(async () => {
    if (demoLibrary) {
      const nextPapers = resolveDemoPapers();

      setSettings(demoLibrary.settings);
      setCategories(demoLibrary.categories);
      setTags(uniqueLiteratureTags(demoLibrary.papers));
      setPapers(nextPapers);
      setSelectedPaperId((current) => resolveSelectedPaperId(current, nextPapers));
      setStatusMessage(demoLibrary.statusMessage);
      return;
    }

    const [nextCategories, nextTags, , allPapers] = await Promise.all([
      listLibraryCategories(),
      listLibraryTags(),
      refreshPapers(),
      listLibraryPapers({
        sortBy: 'manual',
        sortDirection: 'asc',
        limit: 5000,
      }),
    ]);

    setCategories(nextCategories);
    setTags(nextTags);
    setSelectedTagId((current) => nextTags.some((tag) => tag.id === current) ? current : null);
    void refreshMineruStatusesForPapers(allPapers);
  }, [demoLibrary, refreshMineruStatusesForPapers, refreshPapers, resolveDemoPapers]);

  const hydrateImportDraftsFromLocalPdf = useCallback(
    async (drafts: ImportDraftItem[]) => {
      if (drafts.length === 0) {
        return;
      }

      setLocalImportMetadataWorking(true);

      try {
        for (const draft of drafts) {
          const preview = await extractLocalPdfMetadataPreview(draft.path).catch(() => null);

          if (!preview) {
            continue;
          }

          setImportDrafts((current) =>
            current.map((item) => {
              if (item.path !== draft.path) {
                return item;
              }

              return mergeLocalPdfMetadataIntoDraft(item, preview);
            }),
          );
        }
      } finally {
        setLocalImportMetadataWorking(false);
      }
    },
    [],
  );

  const beginImportDrafts = useCallback(
    (paths: string[]) => {
      if (demoMode) {
        showDemoLockedMessage();
        return;
      }

      const { pdfPaths, drafts: nextDrafts } = buildImportDraftsFromPdfPaths({
        paths,
        existingDrafts: importDrafts,
        categories,
        selectedCategoryId,
      });

      if (pdfPaths.length === 0) {
        setStatusMessage(l('没有可导入的 PDF 文件', 'No importable PDF files were found'));
        return;
      }

      setImportDrafts((current) => [...current, ...nextDrafts]);
      setImportDialogOpen(true);
      setStatusMessage(
        l(
          `已准备 ${pdfPaths.length} 个 PDF，请确认元数据。`,
          `${pdfPaths.length} PDFs are ready. Please confirm metadata.`,
        ),
      );

      if (nextDrafts.length > 0) {
        void hydrateImportDraftsFromLocalPdf(nextDrafts);
      }
    },
    [
      categories,
      demoMode,
      hydrateImportDraftsFromLocalPdf,
      importDrafts,
      l,
      selectedCategoryId,
      showDemoLockedMessage,
    ],
  );

  useDesktopPdfDrop({
    onPdfPaths: beginImportDrafts,
    onDragStateChange: setDropActive,
  });

  useEffect(() => {
    try {
      localStorage.setItem(PAPER_SORT_STORAGE_KEY, JSON.stringify(paperSort));
    } catch {
    }
  }, [paperSort]);

  useEffect(() => {
    try {
      localStorage.setItem(TITLE_DISPLAY_STORAGE_KEY, titleDisplayMode);
    } catch {
    }
  }, [titleDisplayMode]);

  useEffect(() => {
    setSelectedPaperIds((current) => {
      if (current.length === 0) return current;
      const validIds = new Set(papers.map((paper) => paper.id));
      const next = current.filter((id) => validIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [papers]);

  const toggleSidebarVisibility = useCallback(() => {
    if (canShowInlineSidebar) {
      setSidebarPanelOpen((current) => !current);
    } else {
      setCategoryDrawerOpen((current) => !current);
      setDetailsDrawerOpen(false);
    }
  }, [canShowInlineSidebar]);

  const toggleInspectorVisibility = useCallback(() => {
    if (isWideLayout) {
      setDetailsPanelOpen((current) => !current);
    } else {
      setDetailsDrawerOpen((current) => !current);
      setCategoryDrawerOpen(false);
    }
  }, [isWideLayout]);

  useEffect(() => {
    emitLibraryLayoutState({
      sidebarOpen: canShowInlineSidebar ? sidebarPanelOpen : categoryDrawerOpen,
      inspectorOpen: isWideLayout ? detailsPanelOpen : detailsDrawerOpen,
    });
  }, [canShowInlineSidebar, categoryDrawerOpen, detailsDrawerOpen, detailsPanelOpen, isWideLayout, sidebarPanelOpen]);

  useEffect(() => {
    const onToggleSidebar = () => toggleSidebarVisibility();
    const onToggleInspector = () => toggleInspectorVisibility();
    const onFocusSearch = () => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };

    window.addEventListener(TOGGLE_LIBRARY_SIDEBAR_EVENT, onToggleSidebar);
    window.addEventListener(TOGGLE_LIBRARY_INSPECTOR_EVENT, onToggleInspector);
    window.addEventListener(FOCUS_LIBRARY_SEARCH_EVENT, onFocusSearch);
    return () => {
      window.removeEventListener(TOGGLE_LIBRARY_SIDEBAR_EVENT, onToggleSidebar);
      window.removeEventListener(TOGGLE_LIBRARY_INSPECTOR_EVENT, onToggleInspector);
      window.removeEventListener(FOCUS_LIBRARY_SEARCH_EVENT, onFocusSearch);
    };
  }, [toggleInspectorVisibility, toggleSidebarVisibility]);

  useEffect(() => {
    if (!active) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      const target = event.target as HTMLElement | null;
      const isEditingText = Boolean(
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable),
      );
      if (isEditingText || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.key === '/') {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (event.key === '[') {
        event.preventDefault();
        toggleSidebarVisibility();
        return;
      }

      if (event.key === ']') {
        event.preventDefault();
        toggleInspectorVisibility();
        return;
      }

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (papers.length === 0) return;
        event.preventDefault();
        const currentIndex = papers.findIndex((p) => p.id === selectedPaper?.id);
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const nextIndex = currentIndex < 0
          ? 0
          : Math.max(0, Math.min(papers.length - 1, currentIndex + delta));
        setSelectedPaperId(papers[nextIndex].id);
        return;
      }

      if (event.key === 'Enter' && selectedPaper) {
        if (paperPdfPath(selectedPaper, libraryStorageDir)) {
          event.preventDefault();
          onOpenPaper(selectedPaper);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, libraryStorageDir, onOpenPaper, papers, selectedPaper, toggleInspectorVisibility, toggleSidebarVisibility]);

  useEffect(() => {
    try {
      localStorage.setItem(CATEGORY_SIDEBAR_WIDTH_STORAGE_KEY, String(categorySidebarWidth));
    } catch {
    }
  }, [categorySidebarWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(DETAILS_PANEL_WIDTH_STORAGE_KEY, String(detailsPanelWidth));
    } catch {
    }
  }, [detailsPanelWidth]);

  useEffect(() => {
    selectedCategoryIdRef.current = selectedCategoryId;
  }, [selectedCategoryId]);

  useEffect(() => {
    if (!detailsPanelResizing) {
      return undefined;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const start = detailsPanelResizeStartRef.current;

      setDetailsPanelWidth(clampDetailsPanelWidth(start.width + start.clientX - event.clientX));
    };

    const handlePointerUp = () => {
      setDetailsPanelResizing(false);
    };

    const previousUserSelect = document.body.style.userSelect;
    const previousCursor = document.body.style.cursor;

    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      document.body.style.userSelect = previousUserSelect;
      document.body.style.cursor = previousCursor;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [detailsPanelResizing]);

  useEffect(() => {
    if (!categorySidebarResizing) {
      return undefined;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const start = categorySidebarResizeStartRef.current;

      setCategorySidebarWidth(clampCategorySidebarWidth(start.width + event.clientX - start.clientX));
    };

    const handlePointerUp = () => {
      setCategorySidebarResizing(false);
    };

    const previousUserSelect = document.body.style.userSelect;
    const previousCursor = document.body.style.cursor;

    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      document.body.style.userSelect = previousUserSelect;
      document.body.style.cursor = previousCursor;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [categorySidebarResizing]);

  const handleStartCategorySidebarResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
    }
    categorySidebarResizeStartRef.current = {
      clientX: event.clientX,
      width: categorySidebarWidth,
    };
    setCategorySidebarResizing(true);
  };

  const handleStartDetailsPanelResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
    }
    detailsPanelResizeStartRef.current = {
      clientX: event.clientX,
      width: detailsPanelWidth,
    };
    setDetailsPanelResizing(true);
  };

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);
      setError('');

      try {
        if (demoLibrary) {
          const allCategory = demoLibrary.categories.find((category) => category.systemKey === 'all');
          const currentCategoryId = selectedCategoryIdRef.current;
          const nextSelectedCategoryId =
            currentCategoryId &&
            demoLibrary.categories.some((category) => category.id === currentCategoryId)
              ? currentCategoryId
              : allCategory?.id ?? demoLibrary.categories[0]?.id ?? null;
          const nextPapers = filterDemoPapers(demoLibrary, nextSelectedCategoryId, searchQuery, selectedTagId);

          if (cancelled) {
            return;
          }

          setSettings(demoLibrary.settings);
          setCategories(demoLibrary.categories);
          setTags(uniqueLiteratureTags(demoLibrary.papers));
          setSelectedCategoryId(nextSelectedCategoryId);
          setPapers(nextPapers);
          setSelectedPaperId(nextPapers[0]?.id ?? null);
          setStatusMessage(demoLibrary.statusMessage);
          return;
        }

        const snapshot = await initializeLiteratureLibrary();

        if (cancelled) {
          return;
        }

        const allCategory = snapshot.categories.find((category) => category.systemKey === 'all');

        setSettings(snapshot.settings);
        setCategories(snapshot.categories);
        setTags(uniqueLiteratureTags(snapshot.papers));
        setSelectedCategoryId(allCategory?.id ?? snapshot.categories[0]?.id ?? null);
        setPapers(snapshot.papers);
        setSelectedPaperId(snapshot.papers[0]?.id ?? null);
        setStatusMessage(l('文献库已就绪', 'Library is ready'));
      } catch (nextError) {
        if (!cancelled) {
          const message =
            nextError instanceof Error
              ? nextError.message
              : l('初始化文献库失败', 'Failed to initialize the library');
          setError(message);
          setStatusMessage(message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [demoLibrary]);

  useEffect(() => {
    const handleNativeSummaryUpdated = (event: Event) => {
      const detail = (event as CustomEvent<NativeSummaryUpdatedEventDetail>).detail;

      if (!detail?.paperId) {
        return;
      }

      setPapers((current) =>
        current.map((paper) =>
          paper.id === detail.paperId ? { ...paper, aiSummary: detail.aiSummary } : paper,
        ),
      );
      setPaperStatuses((current) =>
        applyPaperSummaryStatusUpdate(current, detail.paperId, detail.aiSummary),
      );
    };

    const handleNativeMineruStatusUpdated = (event: Event) => {
      const detail = (event as CustomEvent<NativeMineruStatusUpdatedEventDetail>).detail;

      if (!detail?.paperId) {
        return;
      }

      checkedMineruPaperIdsRef.current.add(detail.paperId);
      setPaperStatuses((current) =>
        applyPaperMineruStatusUpdate(current, detail.paperId, detail.mineruParsed),
      );
    };

    window.addEventListener('paperquay:native-summary-updated', handleNativeSummaryUpdated);
    window.addEventListener('paperquay:native-mineru-status-updated', handleNativeMineruStatusUpdated);

    return () => {
      window.removeEventListener('paperquay:native-summary-updated', handleNativeSummaryUpdated);
      window.removeEventListener('paperquay:native-mineru-status-updated', handleNativeMineruStatusUpdated);
    };
  }, []);

  useEffect(() => {
    if (demoLibrary) {
      setPaperStatuses(
        demoLibrary.paperStatuses ??
          buildInitialPaperStatuses(papers),
      );
      return undefined;
    }

    if (loading) {
      return undefined;
    }

    if (mineruStatusConfigKeyRef.current !== mineruStatusConfigKey) {
      mineruStatusConfigKeyRef.current = mineruStatusConfigKey;
      checkedMineruPaperIdsRef.current = new Set();
    }

    let cancelled = false;

    void (async () => {
      const allPapers = await listLibraryPapers({
        sortBy: 'manual',
        sortDirection: 'asc',
        limit: 5000,
      });
      await refreshMineruStatusesForPapers(allPapers, () => cancelled);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    demoLibrary,
    loading,
    mineruStatusConfigKey,
    refreshMineruStatusesForPapers,
  ]);

  useEffect(() => {
    if (loading || !active) {
      return;
    }

    const timer = window.setTimeout(() => {
      void refreshPapers().catch((nextError) => {
        const message =
          nextError instanceof Error ? nextError.message : l('搜索文献失败', 'Failed to search papers');
        setError(message);
      });
    }, 180);

    return () => window.clearTimeout(timer);
  }, [active, loading, l, refreshPapers]);

  const handleSelectCategory = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    setError('');
    void refreshPapers(categoryId).catch((nextError) => {
      const message =
        nextError instanceof Error
          ? nextError.message
          : l('读取分类文献失败', 'Failed to load category papers');
      setError(message);
      setStatusMessage(message);
    });
  };

  const autoTranslateImportedPaperTitles = useCallback(
    async (importedPapers: LiteraturePaper[]) => {
      if (!autoTranslateImportedTitles || demoMode || importedPapers.length === 0) {
        return;
      }

      const candidates = importedPapers.filter(
        (paper) => paper.title.trim().length > 0 && !paper.translatedTitle?.trim(),
      );
      if (candidates.length === 0) {
        return;
      }

      setStatusMessage(
        l(
          `正在自动翻译 ${candidates.length} 篇新文献标题…`,
          `Auto-translating ${candidates.length} imported paper title(s)…`,
        ),
      );

      try {
        let translatedMap: Record<string, string> = {};

        if (onTranslateTitlesBatch) {
          translatedMap = await onTranslateTitlesBatch(
            candidates.map((paper) => ({ paperId: paper.id, title: paper.title })),
          );
        } else if (onTranslateTitle) {
          for (const paper of candidates) {
            try {
              const translated = (await onTranslateTitle(paper.title)).trim();
              if (translated) {
                translatedMap[paper.id] = translated;
              }
            } catch {
            }
          }
        }

        const entries = Object.entries(translatedMap).filter(([, value]) => value.trim().length > 0);
        if (entries.length === 0) {
          return;
        }

        const updatedPairs = await Promise.all(
          entries.map(async ([paperId, translatedTitle]) => {
            try {
              const updated = await updateLibraryPaper({
                paperId,
                translatedTitle: translatedTitle.trim(),
              });
              return [paperId, updated] as const;
            } catch {
              return null;
            }
          }),
        );

        const updatedById = new Map<string, LiteraturePaper>();
        for (const pair of updatedPairs) {
          if (pair) {
            updatedById.set(pair[0], pair[1]);
          }
        }

        if (updatedById.size > 0) {
          setPapers((current) =>
            current.map((paper) => updatedById.get(paper.id) ?? paper),
          );
          setStatusMessage(
            l(
              `已自动翻译 ${updatedById.size} 篇文献标题`,
              `Auto-translated ${updatedById.size} paper title(s)`,
            ),
          );
        }
      } catch (nextError) {
        console.warn('Auto-translate imported titles failed', nextError);
      }
    },
    [autoTranslateImportedTitles, demoMode, l, onTranslateTitle, onTranslateTitlesBatch],
  );

  const handleImportZoteroLibrary = async (preferredDataDir?: string) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    const newlyImportedPapers: LiteraturePaper[] = [];

    setWorking(true);
    setError('');

    try {
      const activeSettings = settings ?? await getLibrarySettings();
      let dataDir = preferredDataDir?.trim() || activeSettings.zoteroLocalDataDir.trim();

      if (!dataDir) {
        dataDir = (await detectLocalZoteroDataDir()) ?? '';
      }

      if (!dataDir) {
        setStatusMessage(
          l(
            '未找到 Zotero 本地数据目录。请先选择包含 zotero.sqlite 的文件夹。',
            'No Zotero local data directory was found. Choose the folder containing zotero.sqlite first.',
          ),
        );
        return;
      }

      const nextSettings = await updateLibrarySettings({
        ...activeSettings,
        zoteroLocalDataDir: dataDir,
      });
      setSettings(nextSettings);
      emitLibrarySettingsUpdated(nextSettings, 'literature-zotero-import');

      setStatusMessage(l('正在读取 Zotero 分类树...', 'Reading Zotero collection tree...'));
      const zoteroCollections = await listLocalZoteroCollections({ dataDir });
      setStatusMessage(l('正在读取 Zotero PDF 条目...', 'Reading Zotero PDF items...'));
      const allZoteroItems = uniqueZoteroItems(await listLocalZoteroLibraryItems({ dataDir }));

      if (zoteroCollections.length === 0 && allZoteroItems.length === 0) {
        setStatusMessage(l('没有可导入的 Zotero PDF。', 'No Zotero PDFs are available to import.'));
        return;
      }

      let currentCategories = await listLibraryCategories();
      const categoryIdByZoteroKey = new Map<string, string>();
      const collectionByKey = new Map(
        zoteroCollections.map((collection) => [collection.collectionKey, collection]),
      );

      const ensureCategoryForCollection = async (
        collection: ZoteroCollection,
        visiting = new Set<string>(),
      ): Promise<string> => {
        const existingId = categoryIdByZoteroKey.get(collection.collectionKey);

        if (existingId) {
          return existingId;
        }

        if (visiting.has(collection.collectionKey)) {
          throw new Error(
            l(
              'Zotero 分类树存在循环引用，无法导入。',
              'The Zotero collection tree has a cycle and cannot be imported.',
            ),
          );
        }

        visiting.add(collection.collectionKey);

        const parentCollection = collection.parentCollectionKey
          ? collectionByKey.get(collection.parentCollectionKey)
          : null;
        const parentId = parentCollection
          ? await ensureCategoryForCollection(parentCollection, visiting)
          : null;
        const normalizedName = collection.name.trim() || l('未命名 Zotero 分类', 'Untitled Zotero Collection');
        const existingCategory = currentCategories.find(
          (category) =>
            !category.isSystem &&
            category.parentId === parentId &&
            categorySignature(category.name, category.parentId) === categorySignature(normalizedName, parentId),
        );
        const category = existingCategory ?? await createLibraryCategory({
          name: normalizedName,
          parentId,
        });

        if (!existingCategory) {
          currentCategories = [...currentCategories, category];
        }

        categoryIdByZoteroKey.set(collection.collectionKey, category.id);
        return category.id;
      };

      const ensureTopLevelCategory = async (name: string): Promise<string> => {
        const normalizedName = name.trim();
        const existingCategory = currentCategories.find(
          (category) =>
            !category.isSystem &&
            category.parentId === null &&
            categorySignature(category.name, category.parentId) === categorySignature(normalizedName, null),
        );
        const category = existingCategory ?? await createLibraryCategory({
          name: normalizedName,
          parentId: null,
        });

        if (!existingCategory) {
          currentCategories = [...currentCategories, category];
        }

        return category.id;
      };

      for (const collection of zoteroCollections) {
        await ensureCategoryForCollection(collection);
      }

      let importedCount = 0;
      let duplicateCount = 0;
      let failedCount = 0;
      let missingPdfCount = 0;
      let unfiledCount = 0;
      const collectionItems: ZoteroLibraryItem[] = [];

      for (const collection of zoteroCollections) {
        const categoryId = categoryIdByZoteroKey.get(collection.collectionKey);

        if (!categoryId) {
          continue;
        }

        const items = await listLocalZoteroCollectionItems({
          dataDir,
          collectionKey: collection.collectionKey,
        });
        collectionItems.push(...items);

        const importableItems = items.filter((item) => item.localPdfPath);
        missingPdfCount += items.length - importableItems.length;

        if (importableItems.length === 0) {
          continue;
        }

        const metadata = Object.fromEntries(
          importableItems.map((item) => [item.localPdfPath as string, metadataFromZoteroItem(item)]),
        );
        const results = await importPdfsToLibrary({
          paths: importableItems.map((item) => item.localPdfPath as string),
          targetCategoryId: categoryId,
          importMode: 'copy',
          metadata,
        });

        for (const result of results) {
          if (result.status === 'imported') {
            importedCount += 1;
            if (result.paper) {
              newlyImportedPapers.push(result.paper);
            }
          } else if (result.status === 'duplicate') {
            duplicateCount += 1;

            if (result.existingPaperId) {
              await assignPaperToLibraryCategory({
                paperId: result.existingPaperId,
                categoryId,
              });
            }
          } else {
            failedCount += 1;
          }
        }
      }

      const unfiledItems = filterZoteroItemsOutsideCollections(allZoteroItems, collectionItems);
      unfiledCount = unfiledItems.length;

      if (unfiledItems.length > 0) {
        const unfiledCategoryId = await ensureTopLevelCategory(l('Zotero 未归档', 'Zotero Unfiled'));
        const importableItems = unfiledItems.filter((item) => item.localPdfPath);
        missingPdfCount += unfiledItems.length - importableItems.length;

        if (importableItems.length > 0) {
          const metadata = Object.fromEntries(
            importableItems.map((item) => [item.localPdfPath as string, metadataFromZoteroItem(item)]),
          );
          const results = await importPdfsToLibrary({
            paths: importableItems.map((item) => item.localPdfPath as string),
            targetCategoryId: unfiledCategoryId,
            importMode: 'copy',
            metadata,
          });

          for (const result of results) {
            if (result.status === 'imported') {
              importedCount += 1;
              if (result.paper) {
                newlyImportedPapers.push(result.paper);
              }
            } else if (result.status === 'duplicate') {
              duplicateCount += 1;

              if (result.existingPaperId) {
                await assignPaperToLibraryCategory({
                  paperId: result.existingPaperId,
                  categoryId: unfiledCategoryId,
                });
              }
            } else {
              failedCount += 1;
            }
          }
        }
      }

      await refreshAll();
      setStatusMessage(
        l(
          `Zotero 导入完成：${zoteroCollections.length} 个分类，${unfiledCount} 个未归档条目，导入 ${importedCount}，重复 ${duplicateCount}，失败 ${failedCount}，缺少本地 PDF ${missingPdfCount}。`,
          `Zotero import finished: ${zoteroCollections.length} collections, ${unfiledCount} unfiled items, ${importedCount} imported, ${duplicateCount} duplicated, ${failedCount} failed, ${missingPdfCount} missing local PDFs.`,
        ),
      );
      if (newlyImportedPapers.length > 0) {
        void autoTranslateImportedPaperTitles(newlyImportedPapers);
      }
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('导入 Zotero 文库失败', 'Failed to import the Zotero library');
      setError(message);
      setStatusMessage(message);
    } finally {
      setWorking(false);
    }
  };

  useEffect(() => {
    const handleLibrarySettingsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<LibrarySettingsUpdatedEventDetail>).detail;

      if (!detail?.settings || detail.source?.startsWith('literature')) {
        return;
      }

      setSettings(detail.settings);
    };

    const handleZoteroImportRequest = (event: Event) => {
      const detail = (event as CustomEvent<ZoteroImportRequestEventDetail>).detail;

      void handleImportZoteroLibrary(detail?.dataDir);
    };

    window.addEventListener(LIBRARY_SETTINGS_UPDATED_EVENT, handleLibrarySettingsUpdated);
    window.addEventListener(ZOTERO_IMPORT_REQUEST_EVENT, handleZoteroImportRequest);

    return () => {
      window.removeEventListener(LIBRARY_SETTINGS_UPDATED_EVENT, handleLibrarySettingsUpdated);
      window.removeEventListener(ZOTERO_IMPORT_REQUEST_EVENT, handleZoteroImportRequest);
    };
  }, [handleImportZoteroLibrary]);

  const handleImportPdfs = async () => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    setError('');

    try {
      const paths = await selectLibraryPdfFiles();

      if (paths.length === 0) {
        setStatusMessage(l('未选择 PDF', 'No PDFs selected'));
        return;
      }

      beginImportDrafts(paths);
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('导入 PDF 失败', 'Failed to import PDFs');
      setError(message);
      setStatusMessage(message);
    }
  };

  const handleImportDraftChange = (path: string, patch: Partial<ImportDraftItem>) => {
    setImportDrafts((current) =>
      current.map((draft) => (draft.path === path ? { ...draft, ...patch } : draft)),
    );
  };

  const handleRemoveImportDraft = (path: string) => {
    setImportDrafts((current) => current.filter((draft) => draft.path !== path));
  };

  const handleAutoFillImportMetadata = useCallback(
    async (targetDrafts = importDrafts, silent = false) => {
      if (demoMode) {
        showDemoLockedMessage();
        return;
      }

      const draftsToLookup = targetDrafts.filter((draft) => draft.path.trim());

      if (draftsToLookup.length === 0) {
        return;
      }

      setMetadataWorking(true);
      setError('');

      let filledCount = 0;
      let missedCount = 0;

      try {
        for (const draft of draftsToLookup) {
          const metadata = await lookupLiteratureMetadata({
            doi: draft.doi || null,
            title: draft.title || titleFromPdfPath(draft.path),
            path: draft.path,
          });

          if (!metadata) {
            missedCount += 1;
            continue;
          }

          const mergedDraft = mergeRemoteMetadataIntoDraft(draft, metadata);
          const changed =
            mergedDraft.title !== draft.title ||
            mergedDraft.authors !== draft.authors ||
            mergedDraft.year !== draft.year ||
            mergedDraft.publication !== draft.publication ||
            mergedDraft.doi !== draft.doi ||
            mergedDraft.url !== draft.url ||
            mergedDraft.abstractText !== draft.abstractText;

          if (!changed) {
            missedCount += 1;
            continue;
          }

          setImportDrafts((current) =>
            current.map((item) =>
              item.path === draft.path ? mergeRemoteMetadataIntoDraft(item, metadata) : item,
            ),
          );
          filledCount += 1;
        }

        if (!silent) {
          setStatusMessage(
            l(
              `元数据补全完成：匹配 ${filledCount}，未匹配 ${missedCount}。`,
              `Metadata enrichment finished: ${filledCount} matched, ${missedCount} not matched.`,
            ),
          );
        }
      } catch (nextError) {
        const message =
          nextError instanceof Error ? nextError.message : l('自动补全元数据失败', 'Failed to auto-fill metadata');
        setError(message);
        setStatusMessage(message);
      } finally {
        setMetadataWorking(false);
      }
    },
    [demoMode, importDrafts, l, showDemoLockedMessage],
  );

  useEffect(() => {
    if (
      !importDialogOpen ||
      importDrafts.length === 0 ||
      metadataWorking ||
      localImportMetadataWorking
    ) {
      return;
    }

    const nextDrafts = importDrafts.filter((draft) => !metadataAttemptedPaths.has(draft.path));

    if (nextDrafts.length === 0) {
      return;
    }

    setMetadataAttemptedPaths((current) => {
      const next = new Set(current);

      nextDrafts.forEach((draft) => next.add(draft.path));
      return next;
    });
    void handleAutoFillImportMetadata(nextDrafts, true);
  }, [
    handleAutoFillImportMetadata,
    importDialogOpen,
    demoMode,
    importDrafts,
    localImportMetadataWorking,
    showDemoLockedMessage,
    metadataAttemptedPaths,
    metadataWorking,
  ]);

  const handleCloseImportDialog = () => {
    if (working) {
      return;
    }

    setImportDialogOpen(false);
    setImportDrafts([]);
    setMetadataAttemptedPaths(new Set());
    setLocalImportMetadataWorking(false);
  };

  const handleConfirmImportDrafts = async () => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    if (importDrafts.length === 0) {
      return;
    }

    setWorking(true);
    setError('');

    try {
      const groupedDrafts = new Map<string, ImportDraftItem[]>();

      for (const draft of importDrafts) {
        const categoryKey = draft.categoryId.trim();
        groupedDrafts.set(categoryKey, [...(groupedDrafts.get(categoryKey) ?? []), draft]);
      }

      const results = [];

      for (const [categoryId, drafts] of groupedDrafts) {
        const metadata = Object.fromEntries(
          drafts.map((draft) => [draft.path, metadataFromDraft(draft)]),
        );
        const imported = await importPdfsToLibrary({
          paths: drafts.map((draft) => draft.path),
          targetCategoryId: categoryId || null,
          metadata,
        });

        results.push(...imported);
      }

      const importedCount = results.filter((result) => result.status === 'imported').length;
      const duplicateCount = results.filter((result) => result.status === 'duplicate').length;
      const failedCount = results.filter((result) => result.status === 'failed').length;
      const duplicateNames = results
        .filter((result) => result.status === 'duplicate')
        .map((result) => getFileNameFromPath(result.sourcePath))
        .slice(0, 3);
      const failedNames = results
        .filter((result) => result.status === 'failed')
        .map((result) => `${getFileNameFromPath(result.sourcePath)}: ${result.message}`)
        .slice(0, 2);

      await refreshAll();
      setImportDialogOpen(false);
      setImportDrafts([]);
      setMetadataAttemptedPaths(new Set());
      setLocalImportMetadataWorking(false);
      const duplicateSummary =
        duplicateNames.length > 0
          ? l(` 重复：${duplicateNames.join('、')}`, ` Duplicates: ${duplicateNames.join(', ')}`)
          : '';
      const failedSummary =
        failedNames.length > 0
          ? l(` 失败：${failedNames.join('；')}`, ` Failed: ${failedNames.join('; ')}`)
          : '';
      setStatusMessage(
        l(
          `导入完成：新增 ${importedCount}，重复 ${duplicateCount}，失败 ${failedCount}。${duplicateSummary}${failedSummary}`,
          `Import finished: ${importedCount} imported, ${duplicateCount} duplicated, ${failedCount} failed.${duplicateSummary}${failedSummary}`,
        ),
      );

      const newlyImportedPapers = results
        .filter((result) => result.status === 'imported' && result.paper)
        .map((result) => result.paper as LiteraturePaper);
      if (newlyImportedPapers.length > 0) {
        void autoTranslateImportedPaperTitles(newlyImportedPapers);
      }
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('导入 PDF 失败', 'Failed to import PDFs');
      setError(message);
      setStatusMessage(message);
    } finally {
      setWorking(false);
    }
  };

  const handleEnrichAllMetadata = async () => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    if (bulkMetadataWorking) {
      return;
    }

    setBulkMetadataWorking(true);
    setError('');

    try {
      const allPapers = await listLibraryPapers({
        sortBy: 'manual',
        sortDirection: 'asc',
        limit: 1000,
      });

      if (allPapers.length === 0) {
        setStatusMessage(l('当前文库没有可解析的文献', 'There are no papers to parse.'));
        return;
      }

      let updatedCount = 0;
      let unchangedCount = 0;
      let missedCount = 0;
      let failedCount = 0;

      for (const [index, paper] of allPapers.entries()) {
        setStatusMessage(
          l(
            `正在解析元数据：${index + 1}/${allPapers.length} - ${paper.title}`,
            `Parsing metadata: ${index + 1}/${allPapers.length} - ${paper.title}`,
          ),
        );

        try {
          const metadata = await lookupLiteratureMetadata({
            doi: paper.doi,
            title: paper.title,
            path: paperPdfPath(paper, libraryStorageDir),
          });

          if (!metadata) {
            missedCount += 1;
            continue;
          }

          const updateRequest = metadataUpdateForPaper(paper, metadata);

          if (!updateRequest) {
            unchangedCount += 1;
            continue;
          }

          await updateLibraryPaper(updateRequest);
          updatedCount += 1;
        } catch {
          failedCount += 1;
        }
      }

      await refreshAll();

      const message = l(
        `元数据解析完成：更新 ${updatedCount}，无需更新 ${unchangedCount}，未匹配 ${missedCount}，失败 ${failedCount}。`,
        `Metadata parsing finished: ${updatedCount} updated, ${unchangedCount} unchanged, ${missedCount} not matched, ${failedCount} failed.`,
      );

      setStatusMessage(message);

      if (failedCount > 0) {
        setError(message);
      }
    } catch (nextError) {
        const message =
          nextError instanceof Error
            ? nextError.message
            : l('批量解析文献元数据失败', 'Failed to parse metadata for all papers');
      setError(message);
      setStatusMessage(message);
    } finally {
      setBulkMetadataWorking(false);
    }
  };

  useEffect(() => {
    const handleMetadataEnrichRequest = () => {
      void handleEnrichAllMetadata();
    };

    window.addEventListener(LIBRARY_METADATA_ENRICH_REQUEST_EVENT, handleMetadataEnrichRequest);

    return () => {
      window.removeEventListener(LIBRARY_METADATA_ENRICH_REQUEST_EVENT, handleMetadataEnrichRequest);
    };
  }, [handleEnrichAllMetadata]);

  const handleCreateCategory = (parentCategory?: LiteratureCategory | null) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    setCategoryNameDialog({
      mode: 'create',
      parentCategory: parentCategory && !parentCategory.isSystem ? parentCategory : null,
    });
  };

  const handleRenameCategory = (category: LiteratureCategory) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    if (category.isSystem) {
      return;
    }

    setCategoryNameDialog({
      mode: 'rename',
      category,
    });
  };

  const validateCategoryName = useCallback(
    (rawName: string): string | null => {
      if (!categoryNameDialog) return null;
      const trimmed = rawName.trim();
      if (!trimmed) {
        return l('分类名称不能为空', 'Category name cannot be empty');
      }
      const normalized = trimmed.toLocaleLowerCase();
      const targetParentId =
        categoryNameDialog.mode === 'create'
          ? (categoryNameDialog.parentCategory?.id ?? null)
          : (categoryNameDialog.category.parentId ?? null);
      const excludeId =
        categoryNameDialog.mode === 'rename' ? categoryNameDialog.category.id : null;
      const duplicate = categories.find(
        (item) =>
          !item.isSystem &&
          item.id !== excludeId &&
          (item.parentId ?? null) === targetParentId &&
          item.name.trim().toLocaleLowerCase() === normalized,
      );
      if (duplicate) {
        return l(
          `同级分类“${trimmed}”已存在，请使用其他名称`,
          `A category named "${trimmed}" already exists at this level`,
        );
      }
      return null;
    },
    [categories, categoryNameDialog, l],
  );

  const handleSubmitCategoryName = async (name: string) => {
    if (demoMode) {
      showDemoLockedMessage();
      setCategoryNameDialog(null);
      return;
    }

    if (!categoryNameDialog) {
      return;
    }

    const validationError = validateCategoryName(name);
    if (validationError) {
      setError(validationError);
      setStatusMessage(validationError);
      return;
    }

    setDialogBusy(true);
    setError('');
    try {
      if (categoryNameDialog.mode === 'create') {
        const category = await createLibraryCategory({
          name,
          parentId: categoryNameDialog.parentCategory?.id ?? null,
        });

        const nextCategories = await listLibraryCategories();
        setCategories(nextCategories);
        setSelectedCategoryId(category.id);
        await refreshPapers(category.id);
        setCategoryNameDialog(null);
        setStatusMessage(
          categoryNameDialog.parentCategory
            ? l(`已创建子分类：${category.name}`, `Created subcategory: ${category.name}`)
            : l(`已创建分类：${category.name}`, `Created category: ${category.name}`),
        );
        return;
      }

      if (name !== categoryNameDialog.category.name) {
        await updateLibraryCategory({
          id: categoryNameDialog.category.id,
          name,
        });
        setCategories(await listLibraryCategories());
        setStatusMessage(l('分类已重命名', 'Category renamed'));
      }

      setCategoryNameDialog(null);
    } catch (nextError) {
      const message =
        nextError instanceof Error
          ? nextError.message
          : categoryNameDialog.mode === 'create'
            ? l('创建分类失败', 'Failed to create category')
            : l('重命名分类失败', 'Failed to rename category');
      setError(message);
      setStatusMessage(message);
    } finally {
      setDialogBusy(false);
    }
  };

  const handleDeleteCategory = (category: LiteratureCategory) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    if (category.isSystem) {
      return;
    }

    setConfirmDialog({
      kind: 'delete-category',
      category,
    });
  };

  const deleteCategoryAfterConfirm = async (category: LiteratureCategory) => {
    setDialogBusy(true);
    setError('');
    try {
      await deleteLibraryCategory(category.id);
      const nextCategories = await listLibraryCategories();
      const allCategory = nextCategories.find((item) => item.systemKey === 'all');
      const nextSelectedCategoryId = allCategory?.id ?? nextCategories[0]?.id ?? null;

      setCategories(nextCategories);
      setSelectedCategoryId(nextSelectedCategoryId);
      await refreshPapers(nextSelectedCategoryId);
      setStatusMessage(l('分类已删除', 'Category deleted'));
      setConfirmDialog(null);
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('删除分类失败', 'Failed to delete category');
      setError(message);
      setStatusMessage(message);
    } finally {
      setDialogBusy(false);
    }
  };

  const handleMoveCategory = async (categoryId: string, parentId: string | null) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    setError('');

    try {
      const movedCategory = await moveLibraryCategory({
        categoryId,
        parentId,
      });

      setCategories(await listLibraryCategories());
      setSelectedCategoryId(movedCategory.id);
      setStatusMessage(
        parentId
          ? l(`已调整分类层级：${movedCategory.name}`, `Updated category hierarchy: ${movedCategory.name}`)
          : l(`已移到顶层分类：${movedCategory.name}`, `Moved category to root: ${movedCategory.name}`),
      );
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('移动分类失败', 'Failed to move category');
      setError(message);
      setStatusMessage(message);
    }
  };

  const reloadAfterPaperUpdate = async (updatedPaper: LiteraturePaper) => {
    const [nextCategories, nextTags] = await Promise.all([
      listLibraryCategories(),
      listLibraryTags(),
    ]);
    setCategories(nextCategories);
    setTags(nextTags);
    const nextTagId = nextTags.some((tag) => tag.id === selectedTagId) ? selectedTagId : null;
    setSelectedTagId(nextTagId);
    const nextPapers = await listLibraryPapers({
      categoryId: selectedCategoryId,
      tagId: nextTagId,
      search: searchQuery,
      sortBy: paperSort.sortBy,
      sortDirection: paperSort.sortDirection,
      limit: 500,
    });
    setPapers(nextPapers);
    setSelectedPaperId(
      nextPapers.some((paper) => paper.id === updatedPaper.id)
        ? updatedPaper.id
        : nextPapers[0]?.id ?? null,
    );
  };

  const handleSavePaper = async (request: UpdatePaperRequest) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    setPaperSaving(true);
    setError('');

    try {
      const updatedPaper = await updateLibraryPaper(request);
      await reloadAfterPaperUpdate(updatedPaper);
      setStatusMessage(l('文献信息已保存', 'Paper metadata saved'));
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('保存文献信息失败', 'Failed to save paper metadata');
      setError(message);
      setStatusMessage(message);
    } finally {
      setPaperSaving(false);
    }
  };

  const handleDeletePaper = (paper: LiteraturePaper) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    setConfirmDialog({
      kind: 'delete-paper',
      paper,
      deleteFiles: selectedCategory?.systemKey === 'all',
    });
  };

  const deletePaperAfterConfirm = async (paper: LiteraturePaper, deleteFiles: boolean) => {
    setPaperSaving(true);
    setDialogBusy(true);
    setError('');

    try {
      await deleteLibraryPaper({ paperId: paper.id, deleteFiles });
      await refreshAll();
      setStatusMessage(
        deleteFiles
          ? l('文献记录和 PDF 文件已删除。', 'Paper record and PDF files deleted.')
          : l('文献记录已删除，PDF 文件未删除。', 'Paper record deleted. PDF files were not deleted.'),
      );
      setConfirmDialog(null);
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('删除文献记录失败', 'Failed to delete paper record');
      setError(message);
      setStatusMessage(message);
    } finally {
      setPaperSaving(false);
      setDialogBusy(false);
    }
  };

  const handlePaperDragStart = (
    event: DragEvent<HTMLDivElement>,
    paper: LiteraturePaper,
  ) => {
    event.dataTransfer.setData('application/x-paperquay-paper-id', paper.id);
    event.dataTransfer.setData('text/plain', paper.id);
    event.dataTransfer.effectAllowed = 'move';
  };

  const assignPaperToCategory = async (paperId: string, category: LiteratureCategory) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    if (category.isSystem) {
      return;
    }

    try {
      await assignPaperToLibraryCategory({
        paperId,
        categoryId: category.id,
      });
      const nextCategories = await listLibraryCategories();

      setCategories(nextCategories);
      setSelectedCategoryId(category.id);
      await refreshPapers(category.id);
      setSelectedPaperId(paperId);
      setStatusMessage(l(`已添加到分类：${category.name}`, `Added to category: ${category.name}`));
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('移动文献失败', 'Failed to move paper');
      setError(message);
      setStatusMessage(message);
    } finally {
      setPaperDragOverCategoryId(null);
    }
  };

  const handlePaperDropOnCategory = (paperId: string, categoryId: string) => {
    const category = categories.find((item) => item.id === categoryId);

    if (!category) {
      setPaperDragOverCategoryId(null);
      return;
    }

    void assignPaperToCategory(paperId, category);
  };

  const handlePaperReorder = async (
    draggedPaperId: string,
    targetPaperId: string,
    placement: 'before' | 'after',
  ) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    if (paperSort.sortBy !== 'manual' || selectedTagId) {
      setStatusMessage(l('请切换到手动排序后再拖拽调整顺序', 'Switch to manual order before drag-sorting papers'));
      return;
    }

    const nextPapers = reorderPaperList(papers, draggedPaperId, targetPaperId, placement);

    if (nextPapers === papers) {
      return;
    }

    setPapers(nextPapers);
    setError('');

    try {
      await reorderLibraryPapers({
        paperIds: nextPapers.map((paper) => paper.id),
      });
      setStatusMessage(l('文献排序已保存', 'Paper order saved'));
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('保存文献排序失败', 'Failed to save paper order');
      setError(message);
      setStatusMessage(message);
      await refreshPapers();
    }
  };

  const handlePaperContextMenu = (
    event: MouseEvent<HTMLDivElement>,
    paper: LiteraturePaper,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedPaperId(paper.id);
    const position = clampFloatingMenuPosition(event.clientX, event.clientY, 240, 220);
    setPaperContextMenu({
      paper,
      x: position.x,
      y: position.y,
    });
  };

  const handleOpenTagDialogFromContextMenu = () => {
    if (demoMode) {
      showDemoLockedMessage();
      setPaperContextMenu(null);
      return;
    }

    const paper = paperContextMenu?.paper;

    setPaperContextMenu(null);

    if (paper) {
      setTagDialogPaper(paper);
    }
  };

  const handleOpenMetadataDialogFromContextMenu = () => {
    if (demoMode) {
      showDemoLockedMessage();
      setPaperContextMenu(null);
      return;
    }

    const paper = paperContextMenu?.paper;

    setPaperContextMenu(null);

    if (paper) {
      setMetadataDialog({
        paper,
        title: paper.title,
        doi: paper.doi ?? '',
      });
    }
  };

  const handleSubmitMetadataDialog = async () => {
    if (demoMode) {
      showDemoLockedMessage();
      setMetadataDialog(null);
      return;
    }

    if (!metadataDialog || metadataDialogBusy) {
      return;
    }

    const title = metadataDialog.title.trim();
    const doi = metadataDialog.doi.trim();

    if (!title && !doi) {
      setError(l('请输入标题或 DOI 后再解析元数据。', 'Enter a title or DOI before parsing metadata.'));
      return;
    }

    setMetadataDialogBusy(true);
    setError('');

    try {
      const metadata = await lookupLiteratureMetadata({
        doi: doi || null,
        title: title || metadataDialog.paper.title,
        path: paperPdfPath(metadataDialog.paper, libraryStorageDir),
      });
      const updateRequest = buildManualMetadataUpdateRequest(
        metadataDialog.paper,
        metadata,
        { title, doi },
      );

      if (!metadata && !updateRequest) {
        setStatusMessage(l('未匹配到元数据，请调整标题或 DOI 后重试。', 'No metadata matched. Adjust the title or DOI and try again.'));
        setError(l('未匹配到元数据。', 'No metadata matched.'));
        return;
      }

      if (!updateRequest) {
        setMetadataDialog(null);
        setStatusMessage(l('文献元数据已是最新。', 'Paper metadata is already up to date.'));
        return;
      }

      const updatedPaper = await updateLibraryPaper(updateRequest);
      await reloadAfterPaperUpdate(updatedPaper);
      setMetadataDialog(null);
      setStatusMessage(
        metadata
          ? l('文献元数据已更新。', 'Paper metadata updated.')
          : l('未匹配到远程元数据，已保存手动输入的标题或 DOI。', 'No remote metadata matched. Manual title or DOI saved.'),
      );
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('解析文献元数据失败', 'Failed to parse paper metadata');
      setError(message);
      setStatusMessage(message);
    } finally {
      setMetadataDialogBusy(false);
    }
  };

  const handleToggleFavoriteFromContextMenu = async () => {
    if (demoMode) {
      showDemoLockedMessage();
      setPaperContextMenu(null);
      return;
    }

    const paper = paperContextMenu?.paper;

    setPaperContextMenu(null);

    if (!paper) {
      return;
    }

    const nextFavorite = !paper.isFavorite;
    setPaperSaving(true);
    setError('');

    try {
      const updatedPaper = await updateLibraryPaper({
        paperId: paper.id,
        isFavorite: nextFavorite,
      });

      await reloadAfterPaperUpdate(updatedPaper);
      setStatusMessage(
        nextFavorite
          ? l('已加入收藏', 'Added to favorites')
          : l('已取消收藏', 'Removed from favorites'),
      );
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('更新收藏状态失败', 'Failed to update favorite status');
      setError(message);
      setStatusMessage(message);
    } finally {
      setPaperSaving(false);
    }
  };

  const handleDeletePaperFromContextMenu = () => {
    const paper = paperContextMenu?.paper;

    setPaperContextMenu(null);

    if (paper) {
      handleDeletePaper(paper);
    }
  };

  const handleSubmitPaperTag = async (tagName: string) => {
    if (demoMode) {
      showDemoLockedMessage();
      setTagDialogPaper(null);
      return;
    }

    if (!tagDialogPaper) {
      return;
    }

    const normalizedTag = tagName.trim();

    if (!normalizedTag) {
      return;
    }

    const existingTags = tagDialogPaper.tags.map((tag) => tag.name.trim()).filter(Boolean);
    const hasTag = existingTags.some(
      (tag) => tag.toLocaleLowerCase() === normalizedTag.toLocaleLowerCase(),
    );

    if (hasTag) {
      setTagDialogPaper(null);
      setStatusMessage(l(`标签已存在：${normalizedTag}`, `Tag already exists: ${normalizedTag}`));
      return;
    }

    setDialogBusy(true);
    setError('');

    try {
      const updatedPaper = await updateLibraryPaper({
        paperId: tagDialogPaper.id,
        tags: [...existingTags, normalizedTag],
      });
      await reloadAfterPaperUpdate(updatedPaper);
      setTagDialogPaper(null);
      setStatusMessage(l(`已添加标签：${normalizedTag}`, `Added tag: ${normalizedTag}`));
    } catch (nextError) {
      const message =
        nextError instanceof Error ? nextError.message : l('添加标签失败', 'Failed to add tag');
      setError(message);
      setStatusMessage(message);
    } finally {
      setDialogBusy(false);
    }
  };

  const handleCategoryDrop = async (
    event: DragEvent<HTMLButtonElement>,
    category: LiteratureCategory,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    if (demoMode) {
      showDemoLockedMessage();
      return;
    }

    if (category.isSystem) {
      return;
    }

    const paperId =
      event.dataTransfer.getData('application/x-paperquay-paper-id') ||
      event.dataTransfer.getData('text/plain');

    if (!paperId) {
      return;
    }

    await assignPaperToCategory(paperId, category);
  };

  const handleToggleMultiSelectPaper = (paperId: string) => {
    setSelectedPaperIds((current) =>
      current.includes(paperId)
        ? current.filter((id) => id !== paperId)
        : [...current, paperId],
    );
  };

  const handleBatchFavorite = async (paperIds: string[]) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }
    const targets = papers.filter((paper) => paperIds.includes(paper.id));
    if (targets.length === 0) return;
    const allFavorited = targets.every((paper) => paper.isFavorite);
    setPaperSaving(true);
    try {
      await Promise.all(
        targets.map((paper) =>
          updateLibraryPaper({ paperId: paper.id, isFavorite: !allFavorited }),
        ),
      );
      await refreshAll();
      setSelectedPaperIds([]);
      setStatusMessage(
        allFavorited
          ? l(`已取消收藏 ${targets.length} 篇文献`, `Unfavorited ${targets.length} papers`)
          : l(`已收藏 ${targets.length} 篇文献`, `Favorited ${targets.length} papers`),
      );
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : l('批量操作失败', 'Batch action failed'));
    } finally {
      setPaperSaving(false);
    }
  };

  const handleBatchAssignCategory = async (paperIds: string[], categoryId: string) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }
    const category = categories.find((item) => item.id === categoryId);
    if (!category || paperIds.length === 0) return;
    setPaperSaving(true);
    try {
      await Promise.all(paperIds.map((paperId) => assignPaperToLibraryCategory({ paperId, categoryId })));
      await refreshAll();
      setSelectedPaperIds([]);
      setStatusMessage(
        l(`已将 ${paperIds.length} 篇文献归入“${category.name}”`, `Moved ${paperIds.length} papers to "${category.name}"`),
      );
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : l('批量归类失败', 'Batch move failed'));
    } finally {
      setPaperSaving(false);
    }
  };

  const handleBatchTranslate = (paperIds: string[]) => {
    if (!onTranslatePaper) return;
    const targets = papers.filter((paper) => paperIds.includes(paper.id));
    if (targets.length === 0) return;
    for (const target of targets) {
      onTranslatePaper(target);
    }
    setSelectedPaperIds([]);
  };

  const handleBatchDelete = async (paperIds: string[]) => {
    if (demoMode) {
      showDemoLockedMessage();
      return;
    }
    if (paperIds.length === 0) return;
    setPaperSaving(true);
    try {
      await Promise.all(paperIds.map((paperId) => deleteLibraryPaper({ paperId, deleteFiles: false })));
      await refreshAll();
      setSelectedPaperIds([]);
      setStatusMessage(l(`已移除 ${paperIds.length} 篇文献记录`, `Removed ${paperIds.length} paper records`));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : l('批量删除失败', 'Batch delete failed'));
    } finally {
      setPaperSaving(false);
    }
  };

  const handleCopySelectedPath = async (fullPath: string) => {
    try {
      await navigator.clipboard.writeText(fullPath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1600);
    } catch {
    }
  };

  const userCategories = useMemo(
    () => categories.filter((category) => !category.isSystem && !category.systemKey),
    [categories],
  );
  const totalLibraryCount = useMemo(
    () => categories.find((category) => category.systemKey === 'all')?.paperCount ?? papers.length,
    [categories, papers.length],
  );
  const selectedPaperPath = selectedPaper ? paperPdfPath(selectedPaper, libraryStorageDir) : null;
  const selectedPaperFileName = selectedPaperPath ? getFileNameFromPath(selectedPaperPath) : null;

  const gridTemplateColumns =
    showInlineCategorySidebar && showInlineDetailsPanel
      ? `${effectiveCategoryWidth}px minmax(340px, 1fr) ${effectiveDetailsWidth}px`
      : showInlineCategorySidebar
        ? `${effectiveCategoryWidth}px minmax(0, 1fr)`
        : showInlineDetailsPanel
          ? `minmax(320px, 1fr) ${effectiveDetailsWidth}px`
          : 'minmax(0, 1fr)';

  return (
    <div
      ref={libraryRootRef}
      className="pq-saas-scope pq-library-workspace relative flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pq-bg-primary)] text-[var(--pq-text)]"
    >
      <div
        className={[
          'relative grid min-h-0 flex-1 gap-2.5 overflow-hidden pt-0.5 pr-2.5',
          showInlineCategorySidebar ? 'pl-0' : 'pl-2.5',
        ].join(' ')}
        style={{
          gridTemplateColumns,
          gridTemplateRows: 'minmax(0, 1fr)',
        }}
      >
        {showInlineCategorySidebar ? (
          <div data-tour="library-sidebar" className="h-full min-h-0 overflow-hidden">
            <LiteratureCategorySidebar
              categories={flatCategories}
              selectedCategoryId={selectedCategoryId}
              tags={tags}
              selectedTagId={selectedTagId}
              onSelectTag={(tagId) => {
                setSelectedTagId(tagId);
                setError('');
                if (tagId) setSelectedCategoryId(categories.find((category) => category.systemKey === 'all')?.id ?? null);
              }}
              onCreateCategory={handleCreateCategory}
              onSelectCategory={handleSelectCategory}
              onRenameCategory={handleRenameCategory}
              onDeleteCategory={handleDeleteCategory}
              onCategoryMove={(categoryId, parentId) => void handleMoveCategory(categoryId, parentId)}
              externalDragOverCategoryId={paperDragOverCategoryId}
              onCategoryDrop={(event, category) => void handleCategoryDrop(event, category)}
            />
          </div>
        ) : null}

        <div data-tour="paper-list" className="h-full min-h-0 overflow-hidden">
          <LiteraturePaperList
            loading={loading}
            working={working}
            papers={papers}
            tags={tags}
            userCategories={userCategories}
            selectedTagId={selectedTagId}
            paperStatuses={paperStatuses}
            showReadingHeatmap={showReadingHeatmap}
            selectedPaper={selectedPaper}
            selectedPaperIds={selectedPaperIds}
            searchQuery={searchQuery}
            searchInputRef={searchInputRef}
            titleDisplayMode={titleDisplayMode}
            sortBy={paperSort.sortBy}
            sortDirection={paperSort.sortDirection}
            error={error}
            onSearchQueryChange={setSearchQuery}
            onTitleDisplayModeChange={setTitleDisplayMode}
            onTagChange={(tagId) => {
              setSelectedTagId(tagId);
              setError('');
              if (tagId) setSelectedCategoryId(categories.find((category) => category.systemKey === 'all')?.id ?? null);
            }}
            onSortChange={(sortBy, sortDirection) => setPaperSort({ sortBy, sortDirection })}
            onImportPdfs={() => void handleImportPdfs()}
            onRefresh={() => void refreshAll()}
            onSelectPaper={(paperId) => {
              setSelectedPaperId(paperId);
              if (!showInlineDetailsPanel && !isCompactLayout) {
                setDetailsDrawerOpen(true);
              }
            }}
            onToggleMultiSelectPaper={handleToggleMultiSelectPaper}
            onClearMultiSelect={() => setSelectedPaperIds([])}
            onBatchFavorite={(ids) => void handleBatchFavorite(ids)}
            onBatchAssignCategory={(ids, catId) => void handleBatchAssignCategory(ids, catId)}
            onBatchTranslate={onTranslatePaper ? handleBatchTranslate : undefined}
            onBatchDelete={(ids) => void handleBatchDelete(ids)}
            onOpenPaper={onOpenPaper}
            onPaperDragStart={handlePaperDragStart}
            onPaperReorder={(draggedPaperId, targetPaperId, placement) =>
              void handlePaperReorder(draggedPaperId, targetPaperId, placement)
            }
            onPaperDropOnCategory={handlePaperDropOnCategory}
            onPaperPointerDragOverCategory={setPaperDragOverCategoryId}
            onPaperContextMenu={handlePaperContextMenu}
          />
        </div>

        {showInlineCategorySidebar ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={l('拖动调整侧栏宽度', 'Drag to resize sidebar')}
            title={l('拖动调整侧栏宽度', 'Drag to resize sidebar')}
            onPointerDown={handleStartCategorySidebarResize}
            onDoubleClick={() => setCategorySidebarWidth(220)}
            className="group absolute bottom-0 top-0 z-40 w-3 -translate-x-1/2 cursor-col-resize touch-none"
            style={{
              left: effectiveCategoryWidth + 5,
              touchAction: 'none',
            }}
          >
            <div
              className={[
                'mx-auto my-3 h-[calc(100%-24px)] w-[2px] rounded-full transition-colors duration-[180ms]',
                categorySidebarResizing
                  ? 'bg-[var(--pq-accent)]'
                  : 'bg-transparent group-hover:bg-[var(--pq-accent-border-strong)]',
              ].join(' ')}
            />
          </div>
        ) : null}

        {showInlineDetailsPanel ? (
          <div data-tour="ai-summary" className="h-full min-h-0 overflow-hidden">
            <LiteraturePaperDetails
              selectedPaper={selectedPaper}
              paperStatus={selectedPaper ? paperStatuses[selectedPaper.id] ?? null : null}
              titleDisplayMode={titleDisplayMode}
              onTranslateTitle={demoMode ? undefined : onTranslateTitle}
              saving={paperSaving}
              onOpenPaper={onOpenPaper}
              onSavePaper={(request) => void handleSavePaper(request)}
              actionState={selectedPaper ? paperActionStates[selectedPaper.id] ?? null : null}
              onRunMineruParse={onRunMineruParse}
              onTranslatePaper={onTranslatePaper}
              onGenerateSummary={onGenerateSummary}
            />
          </div>
        ) : null}

        {showInlineDetailsPanel ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={l('拖动调整检查器宽度', 'Drag to resize inspector')}
            title={l('拖动调整检查器宽度', 'Drag to resize inspector')}
            onPointerDown={handleStartDetailsPanelResize}
            onDoubleClick={() => setDetailsPanelWidth(336)}
            className="group absolute bottom-0 top-0 z-40 w-3 translate-x-1/2 cursor-col-resize touch-none"
            style={{
              right: effectiveDetailsWidth + 15,
              touchAction: 'none',
            }}
          >
            <div
              className={[
                'mx-auto my-3 h-[calc(100%-24px)] w-[2px] rounded-full transition-colors duration-[180ms]',
                detailsPanelResizing
                  ? 'bg-[var(--pq-accent)]'
                  : 'bg-transparent group-hover:bg-[var(--pq-accent-border-strong)]',
              ].join(' ')}
            />
          </div>
        ) : null}
      </div>

      <footer className="flex h-[26px] shrink-0 items-center justify-between gap-4 px-3.5 text-[11px] text-[var(--pq-text-faint)] select-none">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1.5">
            <span
              className={[
                'h-1.5 w-1.5 rounded-full',
                error ? 'bg-[var(--pq-error)]' : 'bg-[var(--pq-accent)]',
              ].join(' ')}
            />
            <span className="truncate max-w-[200px]">
              {error || statusMessage || l('文献库就绪', 'Library ready')}
            </span>
          </span>
          <span className="opacity-40">·</span>
          <span className="shrink-0 tabular-nums">
            {l(`${papers.length} / ${totalLibraryCount} 篇文献`, `${papers.length} / ${totalLibraryCount} papers`)}
          </span>
          {selectedPaperPath && selectedPaperFileName ? (
            <>
              <span className="hidden opacity-40 sm:inline">·</span>
              <button
                type="button"
                onClick={() => void handleCopySelectedPath(selectedPaperPath)}
                title={l(`点击复制路径：${selectedPaperPath}`, `Click to copy path: ${selectedPaperPath}`)}
                className="hidden min-w-0 max-w-[320px] truncate rounded-full px-1.5 py-0.5 font-mono text-[10.5px] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text-muted)] sm:inline-block"
              >
                {copiedPath ? l('已复制文件路径', 'Path copied') : selectedPaperFileName}
              </button>
            </>
          ) : null}
        </div>

        <div className="hidden shrink-0 items-center gap-2.5 text-[10.5px] opacity-80 lg:flex">
          <span>{l('↑↓ 切换', '↑↓ Move')}</span>
          <span>{l('↵ 阅读', '↵ Open')}</span>
          <span>{l('[ 侧栏', '[ Sidebar')}</span>
          <span>{l('] 检查器', '] Inspector')}</span>
        </div>
      </footer>

      {!showInlineCategorySidebar && categoryDrawerOpen ? (
        <div
          className="absolute inset-0 z-50 flex bg-slate-950/20 backdrop-blur-[2px]"
          onClick={() => setCategoryDrawerOpen(false)}
        >
          <div
            data-tour="library-sidebar"
            className="h-full w-[min(260px,84%)] overflow-hidden bg-[var(--pq-sidebar)] shadow-[var(--pq-shadow-dialog)]"
            onClick={(event) => event.stopPropagation()}
          >
            <LiteratureCategorySidebar
              categories={flatCategories}
              selectedCategoryId={selectedCategoryId}
              tags={tags}
              selectedTagId={selectedTagId}
              onSelectTag={(tagId) => {
                setSelectedTagId(tagId);
                setError('');
                if (tagId) setSelectedCategoryId(categories.find((category) => category.systemKey === 'all')?.id ?? null);
                setCategoryDrawerOpen(false);
              }}
              onCreateCategory={handleCreateCategory}
              onSelectCategory={(categoryId) => {
                handleSelectCategory(categoryId);
                setCategoryDrawerOpen(false);
              }}
              onRenameCategory={handleRenameCategory}
              onDeleteCategory={handleDeleteCategory}
              onCategoryMove={(categoryId, parentId) => void handleMoveCategory(categoryId, parentId)}
              externalDragOverCategoryId={paperDragOverCategoryId}
              onCategoryDrop={(event, category) => void handleCategoryDrop(event, category)}
              onClose={() => setCategoryDrawerOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {!showInlineDetailsPanel && detailsDrawerOpen ? (
        <div
          className="absolute inset-0 z-50 flex justify-end bg-slate-950/20 p-2 backdrop-blur-[2px]"
          onClick={() => setDetailsDrawerOpen(false)}
        >
          <div
            data-tour="ai-summary"
            className="h-full w-[min(360px,92%)] overflow-hidden rounded-[14px] shadow-[var(--pq-shadow-dialog)]"
            onClick={(event) => event.stopPropagation()}
          >
            <LiteraturePaperDetails
              selectedPaper={selectedPaper}
              paperStatus={selectedPaper ? paperStatuses[selectedPaper.id] ?? null : null}
              titleDisplayMode={titleDisplayMode}
              onTranslateTitle={demoMode ? undefined : onTranslateTitle}
              saving={paperSaving}
              onOpenPaper={onOpenPaper}
              onSavePaper={(request) => void handleSavePaper(request)}
              actionState={selectedPaper ? paperActionStates[selectedPaper.id] ?? null : null}
              onRunMineruParse={onRunMineruParse}
              onTranslatePaper={onTranslatePaper}
              onGenerateSummary={onGenerateSummary}
              onClose={() => setDetailsDrawerOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {dropActive ? (
        <div className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-[var(--pq-accent-border-strong)] bg-[var(--pq-accent-bg)] text-center backdrop-blur-[2px]">
          <div className="pq-acrylic px-8 py-6">
            <div className="text-xl font-semibold">
              {l('松开鼠标导入 PDF', 'Drop to import PDFs')}
            </div>
            <div className="mt-2 text-sm text-[var(--pq-text-muted)]">
              {l('导入前会先显示元数据确认界面。', 'A metadata confirmation screen will appear before import.')}
            </div>
          </div>
        </div>
      ) : null}

      {paperContextMenu ? createPortal(
        <div
          className="fixed inset-0 z-[10000]"
          onClick={() => setPaperContextMenu(null)}
          onContextMenu={(event) => {
            event.preventDefault();
            setPaperContextMenu(null);
          }}
        >
          <div
            className="pq-acrylic fixed w-60 p-1.5"
            style={{
              left: paperContextMenu.x,
              top: paperContextMenu.y,
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="border-b border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-white/10 dark:text-[#a0a0a0]">
              {paperContextMenu.paper.title}
            </div>
            <button
              type="button"
              onClick={() => void handleToggleFavoriteFromContextMenu()}
              disabled={paperSaving}
              className="mt-1 flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:text-[#e0e0e0] dark:hover:bg-white/[0.06]"
            >
              <Star
                className="mr-2 h-4 w-4 text-amber-500"
                fill={paperContextMenu.paper.isFavorite ? 'currentColor' : 'none'}
                strokeWidth={1.9}
              />
              {paperContextMenu.paper.isFavorite
                ? l('取消收藏', 'Remove from Favorites')
                : l('加入收藏', 'Add to Favorites')}
            </button>
            <button
              type="button"
              onClick={handleOpenTagDialogFromContextMenu}
              className="mt-1 flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-[#e0e0e0] dark:hover:bg-white/[0.06]"
            >
              <Tag className="mr-2 h-4 w-4 text-cyan-600 dark:text-cyan-200" strokeWidth={1.9} />
              {l('添加自定义标签', 'Add Custom Tag')}
            </button>
            <button
              type="button"
              onClick={() => void handleOpenMetadataDialogFromContextMenu()}
              className="mt-1 flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-[#e0e0e0] dark:hover:bg-white/[0.06]"
            >
              <Sparkles className="mr-2 h-4 w-4 text-violet-600 dark:text-violet-200" strokeWidth={1.9} />
              {l('解析元数据', 'Parse Metadata')}
            </button>
            <div className="my-1 border-t border-slate-100 dark:border-white/10" />
            <button
              type="button"
              onClick={handleDeletePaperFromContextMenu}
              className="flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-400/10"
            >
              <Trash2 className="mr-2 h-4 w-4" strokeWidth={1.9} />
              {l('删除文献记录', 'Delete Paper Record')}
            </button>
          </div>
        </div>,
        document.body,
      ) : null}

      {metadataDialog ? createPortal(
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-[2px]"
          onMouseDown={() => {
            if (!metadataDialogBusy) {
              setMetadataDialog(null);
            }
          }}
        >
          <form
            className="pq-card w-[min(520px,calc(100vw-32px))] p-4 shadow-[var(--pq-shadow-dialog)]"
            onMouseDown={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmitMetadataDialog();
            }}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--pq-accent-bg)] text-[var(--pq-accent)]">
                <Sparkles className="h-4.5 w-4.5" strokeWidth={1.9} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-[var(--pq-text)]">
                  {l('解析元数据', 'Parse Metadata')}
                </h2>
                <p className="mt-1 text-sm leading-6 text-[var(--pq-text-muted)]">
                  {l('先修正标题或 DOI，再用这些信息重新匹配并更新文献元数据。', 'Correct the title or DOI first, then use them to match and update paper metadata.')}
                </p>
              </div>
            </div>

            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--pq-text-muted)]">
                {l('标题', 'Title')}
              </span>
              <input
                value={metadataDialog.title}
                onChange={(event) =>
                  setMetadataDialog((current) =>
                    current ? { ...current, title: event.target.value } : current,
                  )
                }
                className="pq-input h-10 w-full px-3 text-sm"
                autoFocus
              />
            </label>

            <label className="mt-3 block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--pq-text-muted)]">
                DOI
              </span>
              <input
                value={metadataDialog.doi}
                onChange={(event) =>
                  setMetadataDialog((current) =>
                    current ? { ...current, doi: event.target.value } : current,
                  )
                }
                placeholder="10.xxxx/xxxxx"
                className="pq-input h-10 w-full px-3 text-sm"
              />
            </label>

            <div className="mt-3 rounded-[var(--pq-radius-sm)] border border-[var(--pq-border-subtle)] bg-[var(--pq-bg-secondary)] px-3 py-2 text-xs leading-5 text-[var(--pq-text-faint)]">
              <div className="font-medium text-[var(--pq-text-muted)]">{l('PDF 文件', 'PDF File')}</div>
              <div
                className="mt-0.5 truncate"
                title={paperPdfPath(metadataDialog.paper, libraryStorageDir) || undefined}
              >
                {paperPdfPath(metadataDialog.paper, libraryStorageDir) ||
                  l('未找到 PDF 路径', 'No PDF path found')}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMetadataDialog(null)}
                disabled={metadataDialogBusy}
                className="pq-button h-9 px-3 text-sm"
              >
                {l('取消', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={metadataDialogBusy}
                className="pq-button-primary h-9 px-3 text-sm disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" strokeWidth={1.9} />
                {metadataDialogBusy ? l('解析中...', 'Parsing...') : l('解析并更新', 'Parse and Update')}
              </button>
            </div>
          </form>
        </div>,
        document.body,
      ) : null}

      <ImportConfirmationDialog
        open={importDialogOpen}
        drafts={importDrafts}
        categories={categories}
        working={working}
        metadataWorking={metadataWorking || localImportMetadataWorking}
        onDraftChange={handleImportDraftChange}
        onRemoveDraft={handleRemoveImportDraft}
        onAutoFillMetadata={() => void handleAutoFillImportMetadata(importDrafts)}
        onClose={handleCloseImportDialog}
        onConfirm={() => void handleConfirmImportDrafts()}
      />

      <LibraryTextInputDialog
        open={categoryNameDialog !== null}
        title={
          categoryNameDialog?.mode === 'rename'
            ? l('重命名分类', 'Rename Category')
            : categoryNameDialog?.parentCategory
              ? l('新建子分类', 'New Subcategory')
              : l('新建分类', 'New Category')
        }
        description={
          categoryNameDialog?.mode === 'create' && categoryNameDialog.parentCategory
            ? l(`在“${categoryNameDialog.parentCategory.name}”下创建子分类。`, `Create a subcategory under "${categoryNameDialog.parentCategory.name}".`,
              )
            : categoryNameDialog?.mode === 'create'
              ? l('分类会显示在文库目录树中，可通过拖拽调整位置。', 'The category will appear in the library tree and can be rearranged by drag and drop.')
              : l('只会修改分类名称，不会移动或删除 PDF 文件。', 'Only the category name changes. Paper files are not moved or deleted.')
        }
        label={l('分类名称', 'Category Name')}
        initialValue={categoryNameDialog?.mode === 'rename' ? categoryNameDialog.category.name : ''}
        placeholder={l('例如：文献综述', 'e.g. Literature Review')}
        confirmLabel={categoryNameDialog?.mode === 'rename' ? l('保存', 'Save') : l('创建', 'Create')}
        cancelLabel={l('取消', 'Cancel')}
        busy={dialogBusy}
        validate={validateCategoryName}
        onClose={() => {
          if (!dialogBusy) {
            setCategoryNameDialog(null);
          }
        }}
        onSubmit={(value) => void handleSubmitCategoryName(value)}
      />

      <LibraryTextInputDialog
        open={tagDialogPaper !== null}
        suggestions={tags.filter((tag) => !tagDialogPaper?.tags.some((existing) => existing.id === tag.id)).map((tag) => tag.name)}
        title={l('添加自定义标签', 'Add Custom Tag')}
        description={
          tagDialogPaper
            ? l(`为“${tagDialogPaper.title}”添加自定义标签。状态徽章不会保存为文献标签。`, `Add a custom tag to "${tagDialogPaper.title}". Status badges are not saved as paper tags.`,
              )
            : ''
        }
        label={l('标签名称', 'Tag Name')}
        initialValue=""
        placeholder={l('例如：待读 / 方法 / 综述', 'e.g. To Read / Method / Review')}
        confirmLabel={l('添加', 'Add')}
        cancelLabel={l('取消', 'Cancel')}
        busy={dialogBusy}
        onClose={() => {
          if (!dialogBusy) {
            setTagDialogPaper(null);
          }
        }}
        onSubmit={(value) => void handleSubmitPaperTag(value)}
      />

      <LibraryConfirmDialog
        open={confirmDialog !== null}
        title={
          confirmDialog?.kind === 'delete-category'
            ? l('删除分类', 'Delete Category')
            : l('删除文献', 'Delete Paper')
        }
        description={
          confirmDialog?.kind === 'delete-category'
            ? l(`删除分类“${confirmDialog.category.name}”及其所有子分类？这只会移除分类关系，不会删除磁盘上的 PDF 文件。`, `Delete category "${confirmDialog.category.name}" and all subcategories? This only removes category relations and does not delete PDF files on disk.`,
              )
            : confirmDialog?.kind === 'delete-paper'
              ? confirmDialog.deleteFiles
                ? l(`从所有文献中删除“${confirmDialog.paper.title}”？这也会删除磁盘上的 PDF 文件。`, `Delete "${confirmDialog.paper.title}" from All Papers? This will also delete PDF files from disk.`,
                  )
                : l(`删除“${confirmDialog.paper.title}”的文献记录？磁盘上的 PDF 文件不会被删除。`, `Delete the paper record for "${confirmDialog.paper.title}"? PDF files on disk will not be deleted.`,
                  )
              : ''
        }
        confirmLabel={l('删除', 'Delete')}
        cancelLabel={l('取消', 'Cancel')}
        busy={dialogBusy}
        danger
        onClose={() => {
          if (!dialogBusy) {
            setConfirmDialog(null);
          }
        }}
        onConfirm={() => {
          if (!confirmDialog) {
            return;
          }

          if (confirmDialog.kind === 'delete-category') {
            void deleteCategoryAfterConfirm(confirmDialog.category);
            return;
          }

          void deletePaperAfterConfirm(confirmDialog.paper, confirmDialog.deleteFiles);
        }}
      />
    </div>
  );
}

