import type {
  AssignPaperCategoryRequest,
  CreateCategoryRequest,
  DeletePaperRequest,
  LibrarySettings,
  LibrarySnapshot,
  ListPapersRequest,
  LiteratureCategory,
  LiteraturePaper,
  LiteratureTag,
  MoveCategoryRequest,
  ReorderPapersRequest,
  UpdateCategoryRequest,
  UpdatePaperRequest,
} from '../../types/library';
import type { KnowledgeGraphSnapshot } from '../../types/knowledgeGraph';

const PAPER_HISTORY_STORAGE_KEY = 'paper-reader-paper-history-v1';

interface PreviewState {
  settings: LibrarySettings;
  categories: LiteratureCategory[];
  papers: LiteraturePaper[];
  seededHeatmaps: boolean;
}

function makeBins(pattern: number[]): number[] {
  const bins = new Array<number>(120).fill(0);
  const perSeg = Math.floor(120 / pattern.length);
  for (let i = 0; i < pattern.length; i += 1) {
    const segMs = pattern[i];
    if (segMs <= 0) continue;
    const perBin = Math.round(segMs / perSeg);
    for (let j = 0; j < perSeg; j += 1) {
      bins[i * perSeg + j] = perBin;
    }
  }
  return bins;
}

function createInitialPreviewState(): PreviewState {
  const now = Date.now();
  const settings: LibrarySettings = {
    storageDir: 'Preview/Library',
    zoteroLocalDataDir: '',
    importMode: 'copy',
    autoRenameFiles: false,
    fileNamingRule: '{year}-{title}',
    createCategoryFolders: false,
    folderWatchEnabled: false,
    backupEnabled: false,
    preserveOriginalPath: true,
    openAlexEnabled: true,
    openAlexApiKey: '',
    openAlexMailto: '',
  };

  const categories: LiteratureCategory[] = [
    { id: 'sys-all', name: 'All Papers', parentId: null, sortOrder: 0, isSystem: true, systemKey: 'all', createdAt: now, updatedAt: now, paperCount: 3 },
    { id: 'sys-recent', name: 'Recently Imported', parentId: null, sortOrder: 1, isSystem: true, systemKey: 'recent', createdAt: now, updatedAt: now, paperCount: 2 },
    { id: 'sys-uncategorized', name: 'Uncategorized', parentId: null, sortOrder: 2, isSystem: true, systemKey: 'uncategorized', createdAt: now, updatedAt: now, paperCount: 0 },
    { id: 'sys-favorites', name: 'Favorites', parentId: null, sortOrder: 3, isSystem: true, systemKey: 'favorites', createdAt: now, updatedAt: now, paperCount: 2 },
    { id: 'cat-uav', name: '无人机调度', parentId: null, sortOrder: 10, isSystem: false, systemKey: null, createdAt: now, updatedAt: now, paperCount: 2 },
    { id: 'cat-path', name: '路径规划', parentId: null, sortOrder: 11, isSystem: false, systemKey: null, createdAt: now, updatedAt: now, paperCount: 1 },
    { id: 'cat-rl', name: '强化学习', parentId: null, sortOrder: 12, isSystem: false, systemKey: null, createdAt: now, updatedAt: now, paperCount: 1 },
  ];

  const papers: LiteraturePaper[] = [
    {
      id: 'preview-paper-1',
      title: 'Multi-mechanism swarm optimization for multi-UAV task assignment and path planning in transmission line inspection under multi-wind field',
      translatedTitle: '多风场下输电线路巡检多无人机任务分配与路径规划的多机制群优化方法',
      year: '2023',
      publication: 'Applied Soft Computing',
      doi: '10.1016/j.asoc.2023.110421',
      url: null,
      abstractText: 'A multi-mechanism swarm optimization framework for multi-UAV task assignment and 3D path planning under heterogeneous wind fields.',
      keywords: ['Multi-UAV', 'Swarm', 'PathPlanning'],
      importedAt: now - 86_400_000 * 2,
      updatedAt: now - 3_600_000,
      lastReadAt: now - 1_800_000,
      readingProgress: 0.76,
      isFavorite: true,
      userNote: '重点关注第 3.2 节的多风场能耗耦合建模，可作为对比基线。',
      aiSummary: null,
      citation: null,
      source: 'local',
      sortOrder: 0,
      authors: [
        { id: 'a1', name: 'Kun Li', givenName: 'Kun', familyName: 'Li', sortOrder: 0 },
        { id: 'a2', name: 'Xinxin Yan', givenName: 'Xinxin', familyName: 'Yan', sortOrder: 1 },
        { id: 'a3', name: 'Ying Han', givenName: 'Ying', familyName: 'Han', sortOrder: 2 },
      ],
      tags: [
        { id: 'tag-uav', name: 'Multi-UAV', color: null },
        { id: 'tag-swarm', name: 'Swarm', color: null },
        { id: 'tag-path', name: 'PathPlanning', color: null },
      ],
      categoryIds: ['cat-uav', 'cat-path'],
      attachments: [
        {
          id: 'att-1',
          paperId: 'preview-paper-1',
          kind: 'pdf',
          originalPath: 'Preview/Library/paper_mu7zbzzg_d3731684-main.pdf',
          storedPath: 'Preview/Library/paper_mu7zbzzg_d3731684-main.pdf',
          relativePath: 'paper_mu7zbzzg_d3731684-main.pdf',
          fileName: 'paper_mu7zbzzg_d3731684-main.pdf',
          mimeType: 'application/pdf',
          fileSize: 4_820_112,
          contentHash: null,
          createdAt: now - 86_400_000 * 2,
          missing: false,
        },
      ],
    },
    {
      id: 'preview-paper-2',
      title: 'Learning-Guided Adaptive Large Neighborhood Search for Dynamic Multi-UAV Routing',
      translatedTitle: '面向动态多无人机路径优化的学习引导自适应大邻域搜索',
      year: '2026',
      publication: 'IEEE T-ASE',
      doi: '10.1109/TASE.2026.00182',
      url: null,
      abstractText: 'Combines graph neural operator selection with adaptive large neighborhood search for real-time UAV fleet routing.',
      keywords: ['ALNS', 'GNN', 'Multi-UAV'],
      importedAt: now - 86_400_000 * 5,
      updatedAt: now - 86_400_000,
      lastReadAt: now - 7_200_000,
      readingProgress: 0.54,
      isFavorite: true,
      userNote: 'GNN 算子权重预测器结构很简洁，适合迁移到异构任务分配。',
      aiSummary: '## 概览\n提出将图神经网络与自适应大邻域搜索（ALNS）结合的动态多无人机路由框架。\n\n## 方法\n- 构建任务-无人机异构图表示\n- 使用策略网络动态选择破坏与修复算子\n\n## 发现\n- 在 100 节点动态实例上较传统 ALNS 提升 8.4% 收敛速度\n- 在突发风切变扰动下保持更高任务完成率',
      citation: null,
      source: 'local',
      sortOrder: 1,
      authors: [
        { id: 'a4', name: 'Qingrun Wang et al.', givenName: 'Qingrun', familyName: 'Wang', sortOrder: 0 },
      ],
      tags: [
        { id: 'tag-alns', name: 'ALNS', color: null },
        { id: 'tag-gnn', name: 'GNN', color: null },
      ],
      categoryIds: ['cat-uav', 'cat-rl'],
      attachments: [
        {
          id: 'att-2',
          paperId: 'preview-paper-2',
          kind: 'pdf',
          originalPath: 'Preview/Library/learning_guided_alns_2026.pdf',
          storedPath: 'Preview/Library/learning_guided_alns_2026.pdf',
          relativePath: 'learning_guided_alns_2026.pdf',
          fileName: 'learning_guided_alns_2026.pdf',
          mimeType: 'application/pdf',
          fileSize: 3_190_420,
          contentHash: null,
          createdAt: now - 86_400_000 * 5,
          missing: false,
        },
      ],
    },
    {
      id: 'preview-paper-3',
      title: 'Cost-Aware Expected Improvement for Online Multi-Agent Exploration',
      translatedTitle: '面向在线多智能体探索的代价感知期望改进方法',
      year: '2025',
      publication: 'NeurIPS',
      doi: '10.48550/arXiv.2502.09114',
      url: null,
      abstractText: 'Introduces a cost-aware acquisition function balancing information gain and travel energy budget.',
      keywords: ['Swarm', 'GNN'],
      importedAt: now - 86_400_000 * 14,
      updatedAt: now - 86_400_000 * 3,
      lastReadAt: now - 86_400_000 * 2,
      readingProgress: 0.42,
      isFavorite: false,
      userNote: null,
      aiSummary: '## 概览\n提出代价感知采集函数，在在线多智能体探索中权衡信息增益与能耗预算。\n\n## 结论\n在有限电量约束下显著降低冗余采样路径。',
      citation: null,
      source: 'local',
      sortOrder: 2,
      authors: [
        { id: 'a5', name: 'S. Chen', givenName: 'S.', familyName: 'Chen', sortOrder: 0 },
        { id: 'a6', name: 'M. Liu', givenName: 'M.', familyName: 'Liu', sortOrder: 1 },
      ],
      tags: [
        { id: 'tag-swarm', name: 'Swarm', color: null },
        { id: 'tag-gnn', name: 'GNN', color: null },
      ],
      categoryIds: ['cat-rl'],
      attachments: [
        {
          id: 'att-3',
          paperId: 'preview-paper-3',
          kind: 'pdf',
          originalPath: 'Preview/Library/cost_aware_ei_neurips2025.pdf',
          storedPath: 'Preview/Library/cost_aware_ei_neurips2025.pdf',
          relativePath: 'cost_aware_ei_neurips2025.pdf',
          fileName: 'cost_aware_ei_neurips2025.pdf',
          mimeType: 'application/pdf',
          fileSize: 2_640_880,
          contentHash: null,
          createdAt: now - 86_400_000 * 14,
          missing: false,
        },
      ],
    },
  ];

  return {
    settings,
    categories,
    papers,
    seededHeatmaps: false,
  };
}

let previewState: PreviewState | null = null;

function ensurePreviewState(): PreviewState {
  if (!previewState) {
    previewState = createInitialPreviewState();
  }
  if (!previewState.seededHeatmaps && typeof window !== 'undefined') {
    previewState.seededHeatmaps = true;
    seedPreviewHeatmaps();
  }
  return previewState;
}

function seedPreviewHeatmaps() {
  try {
    const raw = window.localStorage.getItem(PAPER_HISTORY_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const now = Date.now();
    const presets: Array<{ id: string; sourceKey: string; pattern: number[] }> = [
      {
        id: 'native-library:preview-paper-1',
        sourceKey: 'preview-1',
        pattern: [420_000, 1_120_000, 180_000, 120_000, 260_000, 480_000, 160_000, 220_000, 940_000, 320_000, 200_000, 560_000, 1_240_000, 280_000, 160_000, 120_000, 260_000, 220_000, 140_000, 120_000, 260_000, 180_000, 100_000, 95_000],
      },
      {
        id: 'native-library:preview-paper-2',
        sourceKey: 'preview-2',
        pattern: [280_000, 620_000, 420_000, 180_000, 140_000, 740_000, 520_000, 260_000, 180_000, 360_000, 480_000, 210_000, 120_000, 90_000, 240_000, 160_000, 120_000, 80_000, 0, 0, 0, 0, 0, 0],
      },
      {
        id: 'native-library:preview-paper-3',
        sourceKey: 'preview-3',
        pattern: [180_000, 380_000, 240_000, 420_000, 310_000, 190_000, 260_000, 480_000, 320_000, 140_000, 110_000, 220_000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      },
    ];
    let dirty = false;
    for (const preset of presets) {
      if (!parsed[preset.id]) {
        const bins = makeBins(preset.pattern);
        const totalMs = bins.reduce((sum, v) => sum + v, 0);
        parsed[preset.id] = {
          version: 6,
          workspaceId: preset.id,
          updatedAt: now,
          selectedQaSessionId: null,
          pdfScrollPositions: {},
          pdfReadingHeatmaps: {
            [preset.sourceKey]: {
              sourceKey: preset.sourceKey,
              binCount: 120,
              bins,
              totalMs,
              updatedAt: now,
            },
          },
          annotations: [],
          qaSessions: [],
        };
        dirty = true;
      }
    }
    if (dirty) {
      window.localStorage.setItem(PAPER_HISTORY_STORAGE_KEY, JSON.stringify(parsed));
      window.dispatchEvent(new CustomEvent('paperquay:reading-heatmap-updated'));
    }
  } catch {
  }
}

function recomputeCounts(state: PreviewState): LiteratureCategory[] {
  const recentCutoff = Date.now() - 86_400_000 * 7;
  return state.categories.map((cat) => {
    if (cat.systemKey === 'all') return { ...cat, paperCount: state.papers.length };
    if (cat.systemKey === 'recent') return { ...cat, paperCount: state.papers.filter((p) => p.importedAt >= recentCutoff).length };
    if (cat.systemKey === 'uncategorized') return { ...cat, paperCount: state.papers.filter((p) => p.categoryIds.length === 0).length };
    if (cat.systemKey === 'favorites') return { ...cat, paperCount: state.papers.filter((p) => p.isFavorite).length };
    return { ...cat, paperCount: state.papers.filter((p) => p.categoryIds.includes(cat.id)).length };
  });
}

function collectTags(papers: LiteraturePaper[]): LiteratureTag[] {
  const map = new Map<string, LiteratureTag>();
  for (const paper of papers) {
    for (const tag of paper.tags) {
      if (!map.has(tag.id)) map.set(tag.id, tag);
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function queryPapers(state: PreviewState, request: ListPapersRequest = {}): LiteraturePaper[] {
  const category = state.categories.find((c) => c.id === request.categoryId);
  const recentCutoff = Date.now() - 86_400_000 * 7;
  const search = request.search?.trim().toLocaleLowerCase() ?? '';

  const filtered = state.papers.filter((paper) => {
    if (category?.systemKey === 'favorites' && !paper.isFavorite) return false;
    if (category?.systemKey === 'uncategorized' && paper.categoryIds.length > 0) return false;
    if (category?.systemKey === 'recent' && paper.importedAt < recentCutoff) return false;
    if (category && !category.isSystem && !paper.categoryIds.includes(category.id)) return false;
    if (request.tagId && !paper.tags.some((t) => t.id === request.tagId)) return false;
    if (search) {
      const hay = [
        paper.title,
        paper.translatedTitle ?? '',
        paper.publication ?? '',
        paper.year ?? '',
        paper.authors.map((a) => a.name).join(' '),
        paper.tags.map((t) => t.name).join(' '),
      ]
        .join(' ')
        .toLocaleLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const dir = request.sortDirection === 'desc' ? -1 : 1;
  return [...filtered].sort((a, b) => {
    switch (request.sortBy) {
      case 'title':
        return a.title.localeCompare(b.title) * dir;
      case 'year':
        return ((Number(a.year) || 0) - (Number(b.year) || 0)) * dir;
      case 'author':
        return (a.authors[0]?.name ?? '').localeCompare(b.authors[0]?.name ?? '') * dir;
      case 'importedAt':
        return (a.importedAt - b.importedAt) * dir;
      case 'updatedAt':
        return (a.updatedAt - b.updatedAt) * dir;
      case 'lastReadAt':
        return ((a.lastReadAt ?? 0) - (b.lastReadAt ?? 0)) * dir;
      default:
        return (a.sortOrder - b.sortOrder) * dir;
    }
  });
}

function buildPreviewGraph(state: PreviewState): KnowledgeGraphSnapshot {
  const nodes: KnowledgeGraphSnapshot['nodes'] = [];
  const edges: KnowledgeGraphSnapshot['edges'] = [];
  const tagIds = new Set<string>();

  for (const paper of state.papers) {
    nodes.push({
      id: `paper:${paper.id}`,
      type: 'paper',
      label: paper.title.slice(0, 42),
      subtitle: `${paper.publication ?? ''} ${paper.year ?? ''}`.trim(),
      paperId: paper.id,
      size: 28,
    });
    for (const tag of paper.tags) {
      const tid = `tag:${tag.name}`;
      if (!tagIds.has(tid)) {
        tagIds.add(tid);
        nodes.push({ id: tid, type: 'tag', label: `#${tag.name}`, tag: tag.name, size: 20 });
      }
      edges.push({
        id: `edge:${paper.id}:${tag.id}`,
        source: `paper:${paper.id}`,
        target: tid,
        type: 'paper_tag',
        label: '标签',
      });
    }
  }

  return { nodes, edges, generatedAt: Date.now() };
}

export async function invokeBrowserPreviewCommand<T = unknown>(
  command: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const state = ensurePreviewState();

  switch (command) {
    case 'library_init': {
      state.categories = recomputeCounts(state);
      const snapshot: LibrarySnapshot = {
        settings: state.settings,
        categories: state.categories,
        papers: queryPapers(state, { sortBy: 'manual', sortDirection: 'asc' }),
      };
      return snapshot as T;
    }
    case 'library_get_settings':
      return state.settings as T;
    case 'library_update_settings': {
      const next = (args.settings ?? {}) as Partial<LibrarySettings>;
      state.settings = { ...state.settings, ...next };
      return state.settings as T;
    }
    case 'library_list_categories': {
      state.categories = recomputeCounts(state);
      return state.categories as T;
    }
    case 'library_list_tags':
      return collectTags(state.papers) as T;
    case 'library_list_papers':
      return queryPapers(state, (args.request ?? {}) as ListPapersRequest) as T;
    case 'library_update_paper': {
      const req = (args.request ?? {}) as UpdatePaperRequest;
      const idx = state.papers.findIndex((p) => p.id === req.paperId);
      if (idx === -1) throw new Error('Paper not found');
      const existing = state.papers[idx];
      const updated: LiteraturePaper = {
        ...existing,
        title: req.title ?? existing.title,
        translatedTitle: req.translatedTitle !== undefined ? req.translatedTitle : existing.translatedTitle,
        year: req.year !== undefined ? req.year : existing.year,
        publication: req.publication !== undefined ? req.publication : existing.publication,
        doi: req.doi !== undefined ? req.doi : existing.doi,
        url: req.url !== undefined ? req.url : existing.url,
        abstractText: req.abstractText !== undefined ? req.abstractText : existing.abstractText,
        keywords: req.keywords ?? existing.keywords,
        isFavorite: typeof req.isFavorite === 'boolean' ? req.isFavorite : existing.isFavorite,
        userNote: req.userNote !== undefined ? req.userNote : existing.userNote,
        citation: req.citation !== undefined ? req.citation : existing.citation,
        authors: req.authors
          ? req.authors.map((name, i) => ({ id: `author-${i}-${name}`, name, givenName: null, familyName: null, sortOrder: i }))
          : existing.authors,
        tags: req.tags
          ? req.tags.map((name) => ({ id: `tag-${name.toLowerCase()}`, name, color: null }))
          : existing.tags,
        updatedAt: Date.now(),
      };
      state.papers[idx] = updated;
      state.categories = recomputeCounts(state);
      return updated as T;
    }
    case 'library_create_category': {
      const req = (args.request ?? {}) as CreateCategoryRequest;
      const trimmedName = req.name.trim();
      const targetParentId = req.parentId ?? null;
      if (!trimmedName) {
        throw new Error('分类名称不能为空');
      }
      const duplicate = state.categories.find(
        (c) =>
          !c.isSystem &&
          (c.parentId ?? null) === targetParentId &&
          c.name.trim().toLocaleLowerCase() === trimmedName.toLocaleLowerCase(),
      );
      if (duplicate) {
        throw new Error(`分类“${trimmedName}”已存在，请使用其他名称`);
      }
      const now = Date.now();
      const created: LiteratureCategory = {
        id: `cat-${now}`,
        name: trimmedName,
        parentId: targetParentId,
        sortOrder: state.categories.length + 10,
        isSystem: false,
        systemKey: null,
        createdAt: now,
        updatedAt: now,
        paperCount: 0,
      };
      state.categories = [...state.categories, created];
      return created as T;
    }
    case 'library_update_category': {
      const req = (args.request ?? {}) as UpdateCategoryRequest;
      const existing = state.categories.find((c) => c.id === req.id);
      if (!existing) throw new Error('Category does not exist');
      const nextName = req.name?.trim() || existing.name;
      const nextParentId = req.parentId !== undefined ? (req.parentId ?? null) : (existing.parentId ?? null);
      const duplicate = state.categories.find(
        (c) =>
          !c.isSystem &&
          c.id !== existing.id &&
          (c.parentId ?? null) === nextParentId &&
          c.name.trim().toLocaleLowerCase() === nextName.toLocaleLowerCase(),
      );
      if (duplicate) {
        throw new Error(`分类“${nextName}”已存在，请使用其他名称`);
      }
      state.categories = state.categories.map((c) =>
        c.id === req.id
          ? {
              ...c,
              name: nextName,
              parentId: nextParentId,
              updatedAt: Date.now(),
            }
          : c,
      );
      return state.categories.find((c) => c.id === req.id) as T;
    }
    case 'library_move_category': {
      const req = (args.request ?? {}) as MoveCategoryRequest;
      const existing = state.categories.find((c) => c.id === req.categoryId);
      if (!existing) throw new Error('Category does not exist');
      const nextParentId = req.parentId ?? null;
      const duplicate = state.categories.find(
        (c) =>
          !c.isSystem &&
          c.id !== existing.id &&
          (c.parentId ?? null) === nextParentId &&
          c.name.trim().toLocaleLowerCase() === existing.name.trim().toLocaleLowerCase(),
      );
      if (duplicate) {
        throw new Error(`目标位置已存在同名分类“${existing.name}”`);
      }
      state.categories = state.categories.map((c) =>
        c.id === req.categoryId ? { ...c, parentId: nextParentId, updatedAt: Date.now() } : c,
      );
      return state.categories.find((c) => c.id === req.categoryId) as T;
    }
    case 'library_delete_category': {
      const categoryId = String(args.categoryId ?? '');
      state.categories = state.categories.filter((c) => c.id !== categoryId);
      state.papers = state.papers.map((p) => ({
        ...p,
        categoryIds: p.categoryIds.filter((id) => id !== categoryId),
      }));
      return undefined as T;
    }
    case 'library_assign_paper_category': {
      const req = (args.request ?? {}) as AssignPaperCategoryRequest;
      state.papers = state.papers.map((p) => {
        if (p.id !== req.paperId) return p;
        const nextIds = p.categoryIds.includes(req.categoryId)
          ? p.categoryIds
          : [...p.categoryIds, req.categoryId];
        return { ...p, categoryIds: nextIds };
      });
      state.categories = recomputeCounts(state);
      return state.papers.find((p) => p.id === req.paperId) as T;
    }
    case 'library_reorder_papers': {
      const req = (args.request ?? {}) as ReorderPapersRequest;
      const orderMap = new Map(req.paperIds.map((id, i) => [id, i]));
      state.papers = state.papers.map((p) => ({
        ...p,
        sortOrder: orderMap.get(p.id) ?? p.sortOrder,
      }));
      return undefined as T;
    }
    case 'library_delete_paper': {
      const req = (args.request ?? {}) as DeletePaperRequest;
      state.papers = state.papers.filter((p) => p.id !== req.paperId);
      state.categories = recomputeCounts(state);
      return undefined as T;
    }
    case 'library_record_paper_read':
    case 'write_text_file':
    case 'approve_write_path':
      return undefined as T;
    case 'library_select_pdf_files':
      return [] as T;
    case 'path_exists': {
      const targetPath = String(args.path ?? '');
      return targetPath.includes('preview-paper-1') as T;
    }
    case 'get_app_default_paths':
      return {
        executableDir: '',
        configPath: '',
        mineruCacheDir: '',
        remotePdfDownloadDir: '',
      } as T;
    case 'read_text_file_if_exists':
    case 'zotero_detect_local_data_dir':
    case 'select_pdf_file':
    case 'select_json_file':
    case 'select_directory':
    case 'notes_get':
    case 'rag_get_document_index_status':
      return null as T;
    case 'notes_list':
    case 'notes_tags':
    case 'notes_backlinks':
    case 'knowledge_graph_list_relations':
    case 'library_get_paper_references':
    case 'list_directory_files':
      return [] as T;
    case 'knowledge_graph_get':
      return buildPreviewGraph(state) as T;
    case 'translate_text_microsoft_free': {
      const opts = (args.options ?? {}) as { text?: string };
      return `[预览模式] ${String(opts.text ?? '').trim()}` as T;
    }
    case 'translate_blocks_microsoft_free': {
      const opts = (args.options ?? {}) as { blocks?: Array<{ blockId: string; text: string }> };
      return (opts.blocks ?? []).map((b) => ({
        blockId: b.blockId,
        translatedText: `[预览模式] ${b.text}`,
      })) as T;
    }
    case 'app_update_get_status':
      return {
        status: 'idle',
        currentVersion: '0.1.26',
        availableVersion: null,
        releaseNotes: null,
        progress: 0,
        error: null,
      } as T;
    default:
      throw new Error('请使用 Electron 桌面端启动以执行本地文件或 AI 接口操作（运行 node electron/dev.cjs）');
  }
}
