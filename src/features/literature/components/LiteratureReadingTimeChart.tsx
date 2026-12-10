import { useMemo, useState } from 'react';
import { useLocaleText } from '../../../i18n/uiLanguage';
import type { PdfReadingHeatmap } from '../../../types/reader';
import {
  formatReadingDuration,
  getReadingHeatStrength,
} from '../../pdf/pdfReadingHeatmap';
import {
  aggregateReadingTimeChartBins,
  READING_TIME_CHART_BAR_COUNT,
} from '../readingTimeChartUtils';

interface LiteratureReadingTimeChartProps {
  heatmap: PdfReadingHeatmap | null;
}

function getTealBarStyle(value: number, maxBarMs: number): { color: string; opacity: number } {
  if (value <= 0 || maxBarMs <= 0) {
    return { color: 'var(--pq-accent)', opacity: 0.2 };
  }

  const ratio = Math.min(1, Math.max(0, value / maxBarMs));
  const strength = Math.max(ratio, getReadingHeatStrength(value));

  if (strength >= 0.72) {
    return { color: '#0d9488', opacity: 0.96 };
  }
  if (strength >= 0.4) {
    return { color: '#14b8a6', opacity: 0.88 };
  }
  return { color: '#5eead4', opacity: 0.85 };
}

export default function LiteratureReadingTimeChart({
  heatmap,
}: LiteratureReadingTimeChartProps) {
  const l = useLocaleText();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const bars = useMemo(() => aggregateReadingTimeChartBins(heatmap), [heatmap]);
  const maxBarMs = useMemo(() => Math.max(0, ...bars), [bars]);
  const totalMs = heatmap?.totalMs ?? 0;
  const activeBarCount = bars.filter((value) => value > 0).length;
  const hasReadingTime = totalMs > 0 && maxBarMs > 0;
  const hoveredValue = hoveredIndex !== null ? bars[hoveredIndex] ?? 0 : null;

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[var(--pq-text-muted)]">
          {l('阅读热力', 'Reading Heatmap')}
        </span>
        <span className="text-[11.5px] tabular-nums text-[var(--pq-text-faint)]">
          {l(
            `活跃 ${activeBarCount}/${READING_TIME_CHART_BAR_COUNT} 区段`,
            `${activeBarCount}/${READING_TIME_CHART_BAR_COUNT} active`,
          )}
        </span>
      </div>

      <div className="pq-soft-block px-3.5 py-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-[20px] font-semibold tracking-tight tabular-nums text-[var(--pq-text)]">
            {formatReadingDuration(totalMs)}
          </div>
          <span className="text-[11px] tabular-nums text-[var(--pq-text-faint)]">
            {hoveredIndex !== null && hoveredValue !== null
              ? l(
                  `区段 ${hoveredIndex + 1}/${READING_TIME_CHART_BAR_COUNT} · ${formatReadingDuration(hoveredValue)}`,
                  `Seg ${hoveredIndex + 1}/${READING_TIME_CHART_BAR_COUNT} · ${formatReadingDuration(hoveredValue)}`,
                )
              : l(`${READING_TIME_CHART_BAR_COUNT} 区段分布`, `${READING_TIME_CHART_BAR_COUNT} segments`)}
          </span>
        </div>

        <div
          className="mt-3 flex h-[64px] items-end gap-[4px]"
          onMouseLeave={() => setHoveredIndex(null)}
        >
          {bars.map((value, index) => {
            const ratio = maxBarMs > 0 ? value / maxBarMs : 0;
            const height = hasReadingTime
              ? value > 0
                ? Math.max(10, Math.round(ratio * 58))
                : 7
              : 7;
            const { color, opacity } = getTealBarStyle(value, maxBarMs);
            const isHovered = hoveredIndex === index;

            return (
              <div
                key={`${index}-${value}`}
                onMouseEnter={() => setHoveredIndex(index)}
                title={l(
                  `文档位置 ${index + 1}/${READING_TIME_CHART_BAR_COUNT}：${formatReadingDuration(value)}`,
                  `Segment ${index + 1}/${READING_TIME_CHART_BAR_COUNT}: ${formatReadingDuration(value)}`,
                )}
                className="flex h-full min-w-0 flex-1 items-end justify-center"
              >
                <span
                  className="w-full max-w-[7px] rounded-full transition-all duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]"
                  style={{
                    height,
                    backgroundColor: color,
                    opacity: isHovered ? 1 : opacity,
                    transform: isHovered ? 'scaleY(1.08)' : undefined,
                    transformOrigin: 'bottom',
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
