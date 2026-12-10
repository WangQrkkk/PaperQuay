import clsx from 'clsx';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useWheelScrollDelegate } from '../../hooks/useWheelScrollDelegate';
import { pickLocaleText, type PreferencesSectionKey } from './readerShared';
import {
  buildReaderPreferencesSections,
  ReaderPreferencesContent,
} from './readerPreferencesContent';
import type { ReaderPreferencesWindowProps } from './readerPreferencesTypes';

export type { ReaderPreferencesWindowProps } from './readerPreferencesTypes';

function normalizePreferencesSection(section: PreferencesSectionKey | undefined): PreferencesSectionKey | undefined {
  return section === 'embedding' ? 'models' : section;
}

export default function ReaderPreferencesWindow({
  open,
  onClose,
  preferredSection,
  settings,
  translatedCount = 0,
  ...contentProps
}: ReaderPreferencesWindowProps) {
  const l = <T,>(zh: T, en: T) => pickLocaleText(settings.uiLanguage, zh, en);
  const sections = buildReaderPreferencesSections(l);
  const [activeSection, setActiveSection] = useState<PreferencesSectionKey>('general');
  const sidebarRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLElement | null>(null);
  const handleSidebarWheelCapture = useWheelScrollDelegate({ rootRef: sidebarRef });
  const handleContentWheelCapture = useWheelScrollDelegate({ rootRef: contentRef });

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const normalizedSection = normalizePreferencesSection(preferredSection);

    if (normalizedSection) {
      setActiveSection(normalizedSection);
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, open, preferredSection]);

  if (!open) {
    return null;
  }

  const activeSectionMeta = sections.find((section) => section.key === activeSection);

  const dialog = (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-4 dark:bg-black/68">
      <button
        type="button"
        aria-label={l('关闭设置窗口', 'Close settings window')}
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />

      <div className="paperquay-settings relative flex h-[min(780px,calc(100vh-20px))] w-[min(1080px,calc(100vw-20px))] flex-col overflow-hidden rounded-[var(--pq-radius-lg)] border border-[var(--pq-border)] bg-[var(--pq-bg-primary)] shadow-[var(--pq-shadow-dialog)] md:flex-row">
        <aside
          ref={sidebarRef}
          onWheelCapture={handleSidebarWheelCapture}
          className="flex shrink-0 flex-col border-b border-[var(--pq-border)] bg-[var(--pq-sidebar)] px-3 py-3 md:min-h-0 md:w-56 md:border-b-0 md:border-r md:px-4 md:py-4 lg:w-64"
        >
          <div className="hidden shrink-0 px-2 pb-4 md:block">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--pq-text-faint)]">
              {l('设置', 'Settings')}
            </div>
            <div className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--pq-text)]">
              {l('偏好设置', 'Preferences')}
            </div>
            <div className="mt-1.5 text-xs leading-5 text-[var(--pq-text-muted)]">
              {l(
                '像桌面应用一样管理文库、阅读、解析与模型能力。',
                'Manage library, reading, parsing, and model capabilities in a desktop-first workflow.',
              )}
            </div>
          </div>

          <div
            data-wheel-scroll-target
            className="flex gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] md:min-h-0 md:flex-1 md:flex-col md:space-y-1 md:overflow-x-visible md:overflow-y-auto md:overscroll-y-contain md:pr-1 [&::-webkit-scrollbar]:hidden"
          >
            {sections.map((section) => (
              <button
                key={section.key}
                type="button"
                onClick={() => setActiveSection(section.key)}
                className={clsx(
                  'flex shrink-0 items-center gap-2 rounded-[var(--pq-radius-sm)] px-3 py-2 text-left transition-all duration-150 md:w-full md:items-start md:gap-3 md:rounded-[var(--pq-radius-md)] md:py-2.5',
                  activeSection === section.key
                    ? 'bg-[var(--pq-accent-soft)] text-[var(--pq-accent)] ring-1 ring-[var(--pq-accent-ring)]'
                    : 'text-[var(--pq-text-muted)] hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)]',
                )}
              >
                <span
                  className={clsx(
                    'shrink-0 md:mt-0.5',
                    activeSection === section.key
                      ? 'text-[var(--pq-accent)]'
                      : 'text-[var(--pq-text-faint)]',
                  )}
                >
                  {section.icon}
                </span>
                <span className="min-w-0">
                  <span className="block whitespace-nowrap text-xs font-medium md:whitespace-normal md:text-sm">
                    {section.title}
                  </span>
                  <span
                    className={clsx(
                      'mt-0.5 hidden text-xs leading-5 md:block',
                      activeSection === section.key
                        ? 'text-[var(--pq-text-muted)]'
                        : 'text-[var(--pq-text-faint)]',
                    )}
                  >
                    {section.description}
                  </span>
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 hidden shrink-0 rounded-[var(--pq-radius-md)] border border-[var(--pq-border)] bg-[var(--pq-surface-1)] p-3 text-xs leading-5 text-[var(--pq-text-muted)] md:block">
            {l(
              `当前翻译缓存：${translatedCount} 个结构块`,
              `Translation cache: ${translatedCount} blocks`,
            )}
          </div>
        </aside>

        <section
          ref={contentRef}
          onWheelCapture={handleContentWheelCapture}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <header className="flex items-center justify-between gap-3 border-b border-[var(--pq-border)] bg-[var(--pq-surface-1)] px-4 py-3.5 sm:px-6 sm:py-4">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--pq-text-faint)]">
                {activeSectionMeta?.title}
              </div>
              <div className="mt-0.5 truncate text-base font-semibold text-[var(--pq-text)] sm:text-lg">
                {activeSectionMeta?.description}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="pq-button h-9 shrink-0 px-3 text-xs sm:text-sm"
            >
              <X className="h-4 w-4" strokeWidth={1.8} />
              {l('关闭', 'Close')}
            </button>
          </header>

          <div
            data-wheel-scroll-target
            className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 pb-10 sm:px-6 sm:py-6"
          >
            <div className="mx-auto max-w-3xl">
              <ReaderPreferencesContent
                activeSection={activeSection}
                l={l}
                settings={settings}
                {...contentProps}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
}
