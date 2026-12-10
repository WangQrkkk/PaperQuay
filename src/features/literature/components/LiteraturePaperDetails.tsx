import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpenText,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Languages,
  Loader2,
  Pencil,
  Save,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useAppLocale, useLocaleText } from '../../../i18n/uiLanguage';
import { useWheelScrollDelegate } from '../../../hooks/useWheelScrollDelegate';
import type {
  LiteraturePaper,
  LiteraturePaperTaskKind,
  LiteraturePaperTaskState,
  UpdatePaperRequest,
} from '../../../types/library';
import type { PdfReadingHeatmap } from '../../../types/reader';
import {
  loadPaperHistory,
  PAPER_READING_HEATMAP_UPDATED_EVENT,
} from '../../../utils/paperHistory';
import {
  isPaperPipelineActionDisabled,
  isPaperPipelineBusy,
} from '../../reader/paperTaskState';
import {
  paperAuthors,
  paperPdfPath,
} from '../literatureUi';
import type { LiteraturePaperListStatus, TitleDisplayMode } from './LiteraturePaperList';
import LiteratureReadingTimeChart from './LiteratureReadingTimeChart';

interface LiteraturePaperDetailsProps {
  selectedPaper: LiteraturePaper | null;
  paperStatus?: LiteraturePaperListStatus | null;
  saving: boolean;
  titleDisplayMode?: TitleDisplayMode;
  showTranslatedTitles?: boolean;
  onTranslateTitle?: (title: string) => Promise<string>;
  onOpenPaper: (paper: LiteraturePaper) => void;
  onSavePaper: (request: UpdatePaperRequest) => void;
  actionState?: LiteraturePaperTaskState | null;
  onRunMineruParse?: (paper: LiteraturePaper) => void;
  onTranslatePaper?: (paper: LiteraturePaper) => void;
  onGenerateSummary?: (paper: LiteraturePaper) => void;
  onClose?: () => void;
}

interface PaperEditDraft {
  title: string;
  translatedTitle: string;
  authors: string;
  year: string;
  publication: string;
  doi: string;
  url: string;
  abstractText: string;
  keywords: string;
  tags: string;
  userNote: string;
  citation: string;
}

type OverviewSectionKey =
  | 'overview'
  | 'background'
  | 'problem'
  | 'approach'
  | 'experiment'
  | 'findings'
  | 'conclusion'
  | 'limitations'
  | 'takeaways'
  | 'keywords';

interface ParsedOverviewSection {
  key: OverviewSectionKey;
  title: string;
  content: string;
}

function resolveOverviewSectionKey(title: string): OverviewSectionKey {
  const normalized = title
    .trim()
    .toLocaleLowerCase()
    .replace(/[：:]/g, '');

  if (/keyword|keywords/.test(normalized)) return 'keywords';
  if (/finding|result/.test(normalized)) return 'findings';
  if (/takeaway|insight|contribution/.test(normalized)) return 'takeaways';
  if (/limitation|weakness|constraint/.test(normalized)) return 'limitations';
  if (/conclusion|summary/.test(normalized)) return 'conclusion';
  if (/experiment|validation|evaluation|setup/.test(normalized)) return 'experiment';
  if (/approach|method|model|framework/.test(normalized)) return 'approach';
  if (/problem|question/.test(normalized)) return 'problem';
  if (/background|motivation/.test(normalized)) return 'background';
  return 'overview';
}

function parseOverviewSections(value: string): ParsedOverviewSection[] {
  const normalized = value.replace(/\r\n?/g, '\n').trim();

  if (!normalized) {
    return [];
  }

  const sections: ParsedOverviewSection[] = [];
  let currentTitle = 'Overview';
  let currentKey: OverviewSectionKey = 'overview';
  let currentLines: string[] = [];

  const flush = () => {
    const content = currentLines.join('\n').trim();

    if (!content) {
      currentLines = [];
      return;
    }

    const existingSection = sections.find((section) => section.key === currentKey);

    if (existingSection) {
      existingSection.content = `${existingSection.content}\n${content}`.trim();
    } else {
      sections.push({
        key: currentKey,
        title: currentTitle,
        content,
      });
    }

    currentLines = [];
  };

  for (const line of normalized.split('\n')) {
    const heading = line.match(/^#{1,4}\s+(.+?)\s*$/);

    if (heading) {
      flush();
      currentTitle = heading[1].trim();
      currentKey = resolveOverviewSectionKey(currentTitle);
      continue;
    }

    currentLines.push(line);
  }

  flush();

  return sections.length > 0
    ? sections
    : [
        {
          key: 'overview',
          title: 'Overview',
          content: normalized,
        },
      ];
}

function overviewSectionLabel(
  key: OverviewSectionKey,
  fallbackTitle: string,
  l: <T>(zh: T, en: T) => T,
): string {
  const labels: Record<OverviewSectionKey, string> = {
    overview: l('概览', 'Overview'),
    background: l('背景', 'Background'),
    problem: l('问题', 'Problem'),
    approach: l('方法', 'Approach'),
    experiment: l('实验', 'Experiments'),
    findings: l('发现', 'Findings'),
    conclusion: l('结论', 'Conclusion'),
    limitations: l('局限', 'Limitations'),
    takeaways: l('要点', 'Takeaways'),
    keywords: l('关键词', 'Keywords'),
  };

  return labels[key] || fallbackTitle;
}

function splitOverviewListItems(content: string, key: OverviewSectionKey): string[] {
  const normalized = content.replace(/\r\n?/g, '\n').trim();

  if (!normalized) {
    return [];
  }

  if (key === 'keywords') {
    return normalized
      .split(/[,;\n]/)
      .map((item) => item.replace(/^[-*\s]*/, '').trim())
      .filter(Boolean);
  }

  return normalized
    .split(/\n+/)
    .map((item) => item.replace(/^(\d+[.)]\s*|[-*\s]*)/, '').trim())
    .filter(Boolean);
}

function latestReadingHeatmapForPaper(paperId: string | null | undefined): PdfReadingHeatmap | null {
  if (!paperId) {
    return null;
  }

  const history = loadPaperHistory(`native-library:${paperId}`);

  return Object.values(history?.pdfReadingHeatmaps ?? {})
    .filter((heatmap) => heatmap.totalMs > 0)
    .sort((left, right) => right.updatedAt - left.updatedAt)[0] ?? null;
}

function buildBibtexCitation(paper: LiteraturePaper): string {
  if (paper.citation?.trim()) {
    return paper.citation.trim();
  }
  const firstAuthor = paper.authors[0]?.name?.split(/\s+/).pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'paper';
  const year = paper.year?.trim() || 'nd';
  const key = `${firstAuthor.toLowerCase()}${year}`;
  const authors = paper.authors.map((a) => a.name).join(' and ') || 'Unknown';
  const lines = [
    `@article{${key},`,
    `  title = {${paper.title}},`,
    `  author = {${authors}},`,
  ];
  if (paper.publication?.trim()) {
    lines.push(`  journal = {${paper.publication.trim()}},`);
  }
  if (paper.year?.trim()) {
    lines.push(`  year = {${paper.year.trim()}},`);
  }
  if (paper.doi?.trim()) {
    lines.push(`  doi = {${paper.doi.trim()}},`);
  }
  lines.push('}');
  return lines.join('\n');
}

function draftFromPaper(paper: LiteraturePaper | null): PaperEditDraft {
  return {
    title: paper?.title ?? '',
    translatedTitle: paper?.translatedTitle ?? '',
    authors: paper?.authors.map((author) => author.name).join(', ') ?? '',
    year: paper?.year ?? '',
    publication: paper?.publication ?? '',
    doi: paper?.doi ?? '',
    url: paper?.url ?? '',
    abstractText: paper?.abstractText ?? '',
    keywords: paper?.keywords.join(', ') ?? '',
    tags: paper?.tags.map((tag) => tag.name).join(', ') ?? '',
    userNote: paper?.userNote ?? '',
    citation: paper?.citation ?? '',
  };
}

function splitList(value: string): string[] {
  return value
    .split(/[;,，；]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function inputValue(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function FieldLabel({ children }: { children: string }) {
  return (
    <div className="mb-1 text-[11px] font-medium text-[var(--pq-text-faint)]">
      {children}
    </div>
  );
}

function TextInput({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="h-9 w-full rounded-[10px] bg-[var(--pq-surface-1)] px-3 text-[13px] text-[var(--pq-text)] outline-none ring-1 ring-[var(--pq-border)] transition-all duration-[180ms] placeholder:text-[var(--pq-text-faint)] focus:ring-[var(--pq-accent)]"
    />
  );
}

function TextArea({
  value,
  rows = 3,
  placeholder,
  onChange,
}: {
  value: string;
  rows?: number;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <textarea
      value={value}
      rows={rows}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="w-full resize-none rounded-[10px] bg-[var(--pq-surface-1)] px-3 py-2 text-[13px] leading-5 text-[var(--pq-text)] outline-none ring-1 ring-[var(--pq-border)] transition-all duration-[180ms] placeholder:text-[var(--pq-text-faint)] focus:ring-[var(--pq-accent)]"
    />
  );
}

function PipelineModuleTile({
  label,
  statusText,
  icon,
  completed,
  running,
  progressRatio,
  disabled,
  dataTour,
  onClick,
}: {
  label: string;
  statusText: string;
  icon: ReactNode;
  completed: boolean;
  running: boolean;
  progressRatio: number | null;
  disabled?: boolean;
  dataTour?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-tour={dataTour}
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'group relative flex min-w-0 flex-col items-start overflow-hidden rounded-[12px] p-2.5 text-left transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] disabled:cursor-default disabled:opacity-55',
        completed
          ? 'bg-[var(--pq-accent-soft)] hover:bg-[var(--pq-accent-bg-hover)]'
          : running
            ? 'bg-[var(--pq-accent-soft)] ring-1 ring-[var(--pq-accent-ring)]'
            : 'bg-[var(--pq-surface-2)] hover:bg-[var(--pq-hover)]',
      )}
    >
      <span
        className={clsx(
          'flex h-7 w-7 items-center justify-center rounded-[9px] transition-all duration-[180ms]',
          completed || running
            ? 'bg-[var(--pq-surface-1)] text-[var(--pq-accent)] shadow-[var(--pq-shadow-sm)]'
            : 'bg-[var(--pq-surface-1)]/85 text-[var(--pq-text-muted)] shadow-[var(--pq-shadow-sm)] group-hover:text-[var(--pq-accent)]',
        )}
      >
        {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.1} /> : icon}
      </span>

      <span className="mt-2.5 block w-full truncate text-[12px] font-semibold text-[var(--pq-text)]">
        {label}
      </span>
      <span
        className={clsx(
          'mt-0.5 block w-full truncate text-[11px] font-medium',
          completed || running ? 'text-[var(--pq-accent)]' : 'text-[var(--pq-text-faint)]',
        )}
      >
        {statusText}
      </span>

      {running ? (
        <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-black/[0.06] dark:bg-white/[0.08]">
          <span
            className={clsx(
              'block h-full rounded-full bg-[var(--pq-accent)] transition-all duration-300',
              progressRatio === null && 'animate-pulse',
            )}
            style={{ width: `${progressRatio ?? 55}%` }}
          />
        </span>
      ) : null}
    </button>
  );
}

export default function LiteraturePaperDetails({
  selectedPaper,
  paperStatus = null,
  saving,
  titleDisplayMode,
  showTranslatedTitles = false,
  onTranslateTitle,
  onOpenPaper,
  onSavePaper,
  actionState,
  onRunMineruParse,
  onTranslatePaper,
  onGenerateSummary,
  onClose,
}: LiteraturePaperDetailsProps) {
  const l = useLocaleText();
  const locale = useAppLocale();
  const rootRef = useRef<HTMLElement | null>(null);
  const handleWheelCapture = useWheelScrollDelegate({ rootRef });
  const [editing, setEditing] = useState(false);
  const [translatingTitle, setTranslatingTitle] = useState(false);
  const [titleError, setTitleError] = useState('');
  const [copiedCitation, setCopiedCitation] = useState(false);
  const [quickNote, setQuickNote] = useState(selectedPaper?.userNote ?? '');
  const [noteSaveState, setNoteSaveState] = useState<'idle' | 'saving' | 'saved'>('saved');
  const titleRequest = useRef(0);
  const quickNoteTimerRef = useRef<number | null>(null);
  const [draft, setDraft] = useState<PaperEditDraft>(() => draftFromPaper(selectedPaper));
  const [activeOverviewKey, setActiveOverviewKey] = useState<OverviewSectionKey>('overview');
  const [readingHeatmap, setReadingHeatmap] = useState<PdfReadingHeatmap | null>(() =>
    latestReadingHeatmapForPaper(selectedPaper?.id),
  );

  useEffect(() => {
    titleRequest.current += 1;
    setTranslatingTitle(false);
    setTitleError('');
    setEditing(false);
    setCopiedCitation(false);
    setDraft(draftFromPaper(selectedPaper));
    setQuickNote(selectedPaper?.userNote ?? '');
    setNoteSaveState('saved');
    setReadingHeatmap(latestReadingHeatmapForPaper(selectedPaper?.id));
    if (quickNoteTimerRef.current !== null) {
      window.clearTimeout(quickNoteTimerRef.current);
      quickNoteTimerRef.current = null;
    }
  }, [selectedPaper?.id]);

  useEffect(() => {
    const handleHeatmapUpdated = () => {
      setReadingHeatmap(latestReadingHeatmapForPaper(selectedPaper?.id));
    };

    window.addEventListener(PAPER_READING_HEATMAP_UPDATED_EVENT, handleHeatmapUpdated);
    return () => {
      window.removeEventListener(PAPER_READING_HEATMAP_UPDATED_EVENT, handleHeatmapUpdated);
    };
  }, [selectedPaper?.id]);

  useEffect(() => {
    return () => {
      if (quickNoteTimerRef.current !== null) {
        window.clearTimeout(quickNoteTimerRef.current);
      }
    };
  }, []);

  const patchDraft = (patch: Partial<PaperEditDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  const persistQuickNote = (paperId: string, value: string) => {
    setNoteSaveState('saving');
    onSavePaper({
      paperId,
      userNote: inputValue(value),
    });
    window.setTimeout(() => setNoteSaveState('saved'), 280);
  };

  const handleQuickNoteChange = (nextValue: string) => {
    setQuickNote(nextValue);
    if (!selectedPaper) return;
    setNoteSaveState('saving');
    if (quickNoteTimerRef.current !== null) {
      window.clearTimeout(quickNoteTimerRef.current);
    }
    const targetPaperId = selectedPaper.id;
    quickNoteTimerRef.current = window.setTimeout(() => {
      quickNoteTimerRef.current = null;
      persistQuickNote(targetPaperId, nextValue);
    }, 650);
  };

  const handleQuickNoteBlur = () => {
    if (!selectedPaper) return;
    if (quickNoteTimerRef.current !== null) {
      window.clearTimeout(quickNoteTimerRef.current);
      quickNoteTimerRef.current = null;
      persistQuickNote(selectedPaper.id, quickNote);
    }
  };

  const handleSave = () => {
    if (!selectedPaper) {
      return;
    }

    onSavePaper({
      paperId: selectedPaper.id,
      title: draft.title.trim() || selectedPaper.title,
      translatedTitle: inputValue(draft.translatedTitle),
      authors: splitList(draft.authors),
      year: inputValue(draft.year),
      publication: inputValue(draft.publication),
      doi: inputValue(draft.doi),
      url: inputValue(draft.url),
      abstractText: inputValue(draft.abstractText),
      keywords: splitList(draft.keywords),
      tags: splitList(draft.tags),
      userNote: inputValue(draft.userNote),
      citation: inputValue(draft.citation),
    });
    setQuickNote(draft.userNote);
    setEditing(false);
  };

  const handleTranslateTitle = async () => {
    const title = draft.title.trim();
    if (!onTranslateTitle || !title) return;

    const request = ++titleRequest.current;
    setTranslatingTitle(true);
    setTitleError('');

    try {
      const translation = await onTranslateTitle(title);
      if (request === titleRequest.current) {
        setDraft((current) => current.title.trim() === title
          ? { ...current, translatedTitle: translation }
          : current);
      }
    } catch (error) {
      if (request === titleRequest.current) {
        setTitleError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (request === titleRequest.current) setTranslatingTitle(false);
    }
  };

  const toggleEditing = () => {
    titleRequest.current += 1;
    setTranslatingTitle(false);
    setTitleError('');
    setDraft(draftFromPaper(selectedPaper));
    setEditing(!editing);
  };

  const handleToggleFavorite = () => {
    if (!selectedPaper) {
      return;
    }

    onSavePaper({
      paperId: selectedPaper.id,
      isFavorite: !selectedPaper.isFavorite,
    });
  };

  const handleCopyCitation = async () => {
    if (!selectedPaper) return;
    try {
      await navigator.clipboard.writeText(buildBibtexCitation(selectedPaper));
      setCopiedCitation(true);
      window.setTimeout(() => setCopiedCitation(false), 1600);
    } catch {
    }
  };

  const hasPdf = selectedPaper ? Boolean(paperPdfPath(selectedPaper)) : false;
  const activeTaskKind: LiteraturePaperTaskKind | null =
    actionState?.status === 'running' ? actionState.kind : null;
  const pipelineBusy = isPaperPipelineBusy(actionState);
  const progressRatio = useMemo(() => {
    if (!actionState || actionState.status !== 'running') return null;
    if (typeof actionState.total === 'number' && actionState.total > 0) {
      const completed = typeof actionState.completed === 'number' ? actionState.completed : 0;
      return Math.min(100, Math.max(8, Math.round((completed / actionState.total) * 100)));
    }
    return null;
  }, [actionState]);

  const aiSummary = selectedPaper?.aiSummary?.trim() ?? '';
  const overviewSections = useMemo(() => parseOverviewSections(aiSummary), [aiSummary]);
  const activeOverviewSection =
    overviewSections.find((section) => section.key === activeOverviewKey) ?? overviewSections[0];

  useEffect(() => {
    if (overviewSections.length === 0) {
      setActiveOverviewKey('overview');
      return;
    }

    if (!overviewSections.some((section) => section.key === activeOverviewKey)) {
      setActiveOverviewKey(overviewSections[0].key);
    }
  }, [activeOverviewKey, overviewSections]);

  const effectiveMode: TitleDisplayMode =
    titleDisplayMode ?? (showTranslatedTitles ? 'translated' : 'original');
  const translatedTitle = selectedPaper?.translatedTitle?.trim() || '';
  const primaryTitle =
    selectedPaper
      ? effectiveMode === 'translated' && translatedTitle
        ? translatedTitle
        : selectedPaper.title
      : '';
  const subtitleTitle =
    selectedPaper && translatedTitle
      ? effectiveMode === 'translated'
        ? selectedPaper.title
        : translatedTitle
      : '';

  const venueParts = [
    selectedPaper?.publication?.trim() || null,
    selectedPaper?.year?.trim() || null,
  ].filter(Boolean);

  const mineruDone = Boolean(paperStatus?.mineruParsed);
  const translationDone = Boolean(translatedTitle) || (actionState?.kind === 'translation' && actionState.status === 'success');
  const overviewDone = Boolean(aiSummary) || Boolean(paperStatus?.overviewGenerated);

  return (
    <aside
      ref={rootRef}
      onWheelCapture={handleWheelCapture}
      className="pq-floating-canvas flex h-full min-h-0 flex-col overflow-hidden"
    >
      <div
        data-wheel-scroll-target
        className="h-0 min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-4"
      >
        {selectedPaper ? (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                {venueParts.length > 0 ? (
                  <span className="inline-flex max-w-full items-center truncate rounded-full bg-[var(--pq-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--pq-accent)]">
                    <span className="truncate">{venueParts.join(' · ')}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-[var(--pq-surface-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--pq-text-faint)]">
                    {l('本地文献', 'Local Paper')}
                  </span>
                )}
                {onClose ? (
                  <button
                    type="button"
                    onClick={onClose}
                    className="pq-icon-button h-7 w-7 shrink-0"
                    title={l('收起检查器', 'Close Inspector')}
                    aria-label={l('收起检查器', 'Close Inspector')}
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.9} />
                  </button>
                ) : null}
              </div>

              <h2 className="mt-2.5 break-words text-[15.5px] font-bold leading-[1.38] tracking-tight text-[var(--pq-text)]">
                {primaryTitle}
              </h2>

              {subtitleTitle && subtitleTitle !== primaryTitle ? (
                <p className="mt-1.5 break-words text-[12.5px] leading-[1.5] text-[var(--pq-text-muted)]">
                  {subtitleTitle}
                </p>
              ) : null}

              <p
                className="mt-1.5 text-[12px] leading-5 text-[var(--pq-text-faint)]"
                title={paperAuthors(selectedPaper, locale)}
              >
                {paperAuthors(selectedPaper, locale)}
              </p>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  disabled={!hasPdf}
                  onClick={() => onOpenPaper(selectedPaper)}
                  className="pq-hero-cta group flex-1 px-4 text-[13.5px]"
                >
                  <BookOpenText className="h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>{l('打开阅读', 'Open Reader')}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0 transition-transform duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover:translate-x-0.5"
                    strokeWidth={2.2}
                  />
                </button>

                <button
                  type="button"
                  onClick={handleToggleFavorite}
                  disabled={saving}
                  className={clsx(
                    'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] disabled:opacity-50',
                    selectedPaper.isFavorite
                      ? 'bg-[var(--pq-warning-bg)] text-[var(--pq-warning)]'
                      : 'bg-[var(--pq-surface-2)] text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                  )}
                  title={selectedPaper.isFavorite ? l('取消收藏', 'Remove Favorite') : l('收藏文献', 'Favorite')}
                  aria-label={selectedPaper.isFavorite ? l('取消收藏', 'Remove Favorite') : l('收藏文献', 'Favorite')}
                >
                  <Star
                    className="h-4 w-4"
                    fill={selectedPaper.isFavorite ? 'currentColor' : 'none'}
                    strokeWidth={1.9}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyCitation()}
                  className={clsx(
                    'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                    copiedCitation
                      ? 'bg-[var(--pq-accent-soft)] text-[var(--pq-accent)]'
                      : 'bg-[var(--pq-surface-2)] text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                  )}
                  title={copiedCitation ? l('已复制 BibTeX', 'Copied BibTeX') : l('复制 BibTeX / 引用', 'Copy BibTeX')}
                  aria-label={l('复制 BibTeX / 引用', 'Copy BibTeX')}
                >
                  {copiedCitation ? (
                    <Check className="h-4 w-4" strokeWidth={2.2} />
                  ) : (
                    <Copy className="h-4 w-4" strokeWidth={1.9} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleEditing}
                  disabled={saving}
                  className={clsx(
                    'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] disabled:opacity-50',
                    editing
                      ? 'bg-[var(--pq-accent-soft)] text-[var(--pq-accent)]'
                      : 'bg-[var(--pq-surface-2)] text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                  )}
                  title={editing ? l('取消编辑', 'Cancel Edit') : l('编辑元信息', 'Edit Metadata')}
                  aria-label={editing ? l('取消编辑', 'Cancel Edit') : l('编辑元信息', 'Edit Metadata')}
                >
                  {editing ? <X className="h-4 w-4" strokeWidth={2} /> : <Pencil className="h-4 w-4" strokeWidth={1.9} />}
                </button>
              </div>
            </div>

            {editing ? (
              <div className="pq-soft-block space-y-3 p-3.5">
                <label className="block">
                  <FieldLabel>{l('标题', 'Title')}</FieldLabel>
                  <TextInput value={draft.title} onChange={(value) => patchDraft({ title: value })} />
                </label>

                <div>
                  <label className="block">
                    <FieldLabel>{l('译名', 'Translated Title')}</FieldLabel>
                    <TextInput
                      value={draft.translatedTitle}
                      onChange={(value) => patchDraft({ translatedTitle: value })}
                    />
                  </label>
                  {onTranslateTitle ? (
                    <button
                      type="button"
                      className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-full bg-[var(--pq-surface-1)] px-3 text-[11.5px] font-medium text-[var(--pq-accent)] shadow-[var(--pq-shadow-sm)] transition hover:bg-[var(--pq-accent-soft)] disabled:opacity-50"
                      disabled={saving || translatingTitle || !draft.title.trim()}
                      onClick={() => void handleTranslateTitle()}
                    >
                      <Languages className="h-3.5 w-3.5" strokeWidth={1.9} />
                      {translatingTitle ? l('正在翻译…', 'Translating…') : l('AI 翻译标题', 'Translate Title')}
                    </button>
                  ) : null}
                  {titleError ? <p role="alert" className="mt-1.5 break-words text-xs text-[var(--pq-error)]">{titleError}</p> : null}
                </div>

                <label className="block">
                  <FieldLabel>{l('作者', 'Authors')}</FieldLabel>
                  <TextInput
                    value={draft.authors}
                    placeholder={l('多个作者用逗号分隔', 'Separate with commas')}
                    onChange={(value) => patchDraft({ authors: value })}
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <FieldLabel>{l('年份', 'Year')}</FieldLabel>
                    <TextInput value={draft.year} onChange={(value) => patchDraft({ year: value })} />
                  </label>
                  <label className="block">
                    <FieldLabel>DOI</FieldLabel>
                    <TextInput value={draft.doi} onChange={(value) => patchDraft({ doi: value })} />
                  </label>
                </div>

                <label className="block">
                  <FieldLabel>{l('期刊 / 会议', 'Journal / Conference')}</FieldLabel>
                  <TextInput value={draft.publication} onChange={(value) => patchDraft({ publication: value })} />
                </label>

                <label className="block">
                  <FieldLabel>{l('标签', 'Tags')}</FieldLabel>
                  <TextInput
                    value={draft.tags}
                    placeholder={l('逗号分隔，例如：综述, 待读', 'Comma separated')}
                    onChange={(value) => patchDraft({ tags: value })}
                  />
                </label>

                <label className="block">
                  <FieldLabel>{l('摘要', 'Abstract')}</FieldLabel>
                  <TextArea value={draft.abstractText} rows={3} onChange={(value) => patchDraft({ abstractText: value })} />
                </label>

                <label className="block">
                  <FieldLabel>{l('引用信息 (BibTeX)', 'Citation')}</FieldLabel>
                  <TextArea value={draft.citation} rows={3} onChange={(value) => patchDraft({ citation: value })} />
                </label>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving || translatingTitle}
                    className="pq-button-primary h-8 px-4 text-[12px]"
                  >
                    <Save className="h-3.5 w-3.5" strokeWidth={2} />
                    {saving ? l('保存中...', 'Saving...') : l('保存修改', 'Save')}
                  </button>
                  <button
                    type="button"
                    onClick={toggleEditing}
                    disabled={saving}
                    className="inline-flex h-8 items-center rounded-full px-3 text-[12px] font-medium text-[var(--pq-text-muted)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]"
                  >
                    {l('取消', 'Cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <section>
                  <div className="mb-2 text-[12px] font-medium text-[var(--pq-text-muted)]">
                    {l('AI 处理流水线', 'AI Pipeline')}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <PipelineModuleTile
                      dataTour="overview-mineru-parse"
                      label="MinerU"
                      statusText={
                        pipelineBusy && activeTaskKind === 'mineru'
                          ? l('解析中', 'Running')
                          : mineruDone
                            ? l('已完成', 'Done')
                            : l('点击运行', 'Run')
                      }
                      icon={<FileText className="h-3.5 w-3.5" strokeWidth={1.9} />}
                      completed={mineruDone}
                      running={pipelineBusy && activeTaskKind === 'mineru'}
                      progressRatio={activeTaskKind === 'mineru' ? progressRatio : null}
                      disabled={isPaperPipelineActionDisabled({
                        hasPdf,
                        hasHandler: Boolean(onRunMineruParse),
                        actionState,
                      })}
                      onClick={() => onRunMineruParse?.(selectedPaper)}
                    />

                    <PipelineModuleTile
                      dataTour="overview-translate-document"
                      label={l('全文翻译', 'Translate')}
                      statusText={
                        pipelineBusy && activeTaskKind === 'translation'
                          ? l('翻译中', 'Running')
                          : translationDone
                            ? l('已完成', 'Done')
                            : l('点击运行', 'Run')
                      }
                      icon={<Languages className="h-3.5 w-3.5" strokeWidth={1.9} />}
                      completed={translationDone}
                      running={pipelineBusy && activeTaskKind === 'translation'}
                      progressRatio={activeTaskKind === 'translation' ? progressRatio : null}
                      disabled={isPaperPipelineActionDisabled({
                        hasPdf,
                        hasHandler: Boolean(onTranslatePaper),
                        actionState,
                      })}
                      onClick={() => onTranslatePaper?.(selectedPaper)}
                    />

                    <PipelineModuleTile
                      dataTour="generate-summary"
                      label={l('AI 概览', 'Overview')}
                      statusText={
                        pipelineBusy && activeTaskKind === 'overview'
                          ? l('生成中', 'Running')
                          : overviewDone
                            ? l('已完成', 'Done')
                            : l('点击运行', 'Run')
                      }
                      icon={<Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />}
                      completed={overviewDone}
                      running={pipelineBusy && activeTaskKind === 'overview'}
                      progressRatio={activeTaskKind === 'overview' ? progressRatio : null}
                      disabled={isPaperPipelineActionDisabled({
                        hasPdf,
                        hasHandler: Boolean(onGenerateSummary),
                        actionState,
                      })}
                      onClick={() => onGenerateSummary?.(selectedPaper)}
                    />
                  </div>

                  {actionState && (actionState.status === 'running' || actionState.status === 'error' || actionState.status === 'success') ? (
                    <div
                      className={clsx(
                        'mt-2 flex items-center gap-2 rounded-[10px] px-3 py-2 text-[11.5px]',
                        actionState.status === 'error'
                          ? 'bg-[var(--pq-error-bg)] text-[var(--pq-error)]'
                          : 'bg-[var(--pq-accent-soft)] text-[var(--pq-accent)]',
                      )}
                    >
                      {actionState.status === 'error' ? (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                      ) : actionState.status === 'success' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                      ) : (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={2} />
                      )}
                      <span className="min-w-0 flex-1 truncate">{actionState.message || actionState.label}</span>
                      {typeof actionState.total === 'number' && actionState.total > 0 ? (
                        <span className="shrink-0 font-semibold tabular-nums">
                          {actionState.completed ?? 0}/{actionState.total}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </section>

                <LiteratureReadingTimeChart heatmap={readingHeatmap} />

                <section>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-[var(--pq-text-muted)]">
                      {l('AI 概览', 'AI Overview')}
                    </span>
                    {overviewSections.length > 0 ? (
                      <span className="text-[11px] text-[var(--pq-text-faint)]">
                        {l(`${overviewSections.length} 个部分`, `${overviewSections.length} sections`)}
                      </span>
                    ) : null}
                  </div>

                  {activeOverviewSection ? (
                    <div className="pq-soft-block space-y-2.5 p-3.5">
                      <div className="flex flex-wrap gap-1">
                        {overviewSections.map((section) => {
                          const label = overviewSectionLabel(section.key, section.title, l);
                          const isActive = activeOverviewSection.key === section.key;
                          return (
                            <button
                              key={section.key}
                              type="button"
                              onClick={() => setActiveOverviewKey(section.key)}
                              className={clsx(
                                'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-all duration-[180ms]',
                                isActive
                                  ? 'bg-[var(--pq-surface-1)] text-[var(--pq-accent)] shadow-[var(--pq-shadow-sm)]'
                                  : 'text-[var(--pq-text-muted)] hover:text-[var(--pq-text)]',
                              )}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      {[
                        'findings',
                        'takeaways',
                        'keywords',
                      ].includes(activeOverviewSection.key) ||
                      splitOverviewListItems(
                        activeOverviewSection.content,
                        activeOverviewSection.key,
                      ).length > 1 ? (
                        <ul className="space-y-1.5 text-[12.5px] leading-[1.6] text-[var(--pq-text-secondary)]">
                          {splitOverviewListItems(
                            activeOverviewSection.content,
                            activeOverviewSection.key,
                          ).map((item) => (
                            <li key={item} className="flex gap-2">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--pq-accent)]" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="whitespace-pre-wrap text-[12.5px] leading-[1.6] text-[var(--pq-text-secondary)]">
                          {activeOverviewSection.content}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="pq-soft-block flex flex-col items-center justify-center px-4 py-6 text-center">
                      <span className="text-[12px] text-[var(--pq-text-faint)]">
                        {l('尚未生成结构化概览', 'No structured overview yet')}
                      </span>
                      <button
                        type="button"
                        disabled={isPaperPipelineActionDisabled({
                          hasPdf,
                          hasHandler: Boolean(onGenerateSummary),
                          actionState,
                        })}
                        onClick={() => onGenerateSummary?.(selectedPaper)}
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--pq-surface-1)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--pq-accent)] shadow-[var(--pq-shadow-sm)] transition-all duration-[180ms] hover:-translate-y-px hover:shadow-[var(--pq-shadow-float)] disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
                        {l('一键生成 AI 概览', 'Generate AI Overview')}
                      </button>
                    </div>
                  )}
                </section>

                <section>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-[var(--pq-text-muted)]">
                      {l('随手笔记', 'Quick Note')}
                    </span>
                    <span className="text-[11px] text-[var(--pq-text-faint)]">
                      {noteSaveState === 'saving'
                        ? l('保存中...', 'Saving...')
                        : l('已自动保存', 'Auto-saved')}
                    </span>
                  </div>
                  <textarea
                    value={quickNote}
                    onChange={(event) => handleQuickNoteChange(event.target.value)}
                    onBlur={handleQuickNoteBlur}
                    rows={3}
                    placeholder={l('记下阅读重点、公式推导或对比基线...', 'Jot down reading highlights or takeaways...')}
                    className="pq-soft-block w-full resize-none px-3.5 py-2.5 text-[12.5px] leading-[1.6] text-[var(--pq-text)] outline-none transition-all duration-[180ms] placeholder:text-[var(--pq-text-faint)] focus:bg-[var(--pq-surface-1)] focus:shadow-[0_0_0_3px_var(--pq-focus-ring)]"
                  />
                </section>
              </>
            )}
          </div>
        ) : (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center px-6 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--pq-surface-2)] text-[var(--pq-text-faint)]">
              <FileText className="h-5 w-5" strokeWidth={1.7} />
            </div>
            <div className="mt-3 text-[13.5px] font-semibold text-[var(--pq-text)]">
              {l('未选择文献', 'No Paper Selected')}
            </div>
            <div className="mt-1 text-[12px] leading-5 text-[var(--pq-text-faint)]">
              {l('点击列表中的文献，即可查看 AI 流水线、阅读热力与概览。', 'Select a paper to inspect AI pipeline, reading heatmap, and overview.')}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
