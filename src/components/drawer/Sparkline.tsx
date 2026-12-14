import React, { useId, useMemo, useState } from 'react';
import type { UsgsSparklinePoint } from '../../types/trout';

export interface SparklineProps {
  points: UsgsSparklinePoint[];
  metric?: 'discharge' | 'temp';
  label?: string;
  unit?: string;
  strokeColor?: string;
  height?: number;
  className?: string;
}

interface PlotPoint {
  date: string;
  value: number;
  x: number;
  y: number;
}

function formatAxisNumber(val: number, metric: 'discharge' | 'temp'): string {
  if (metric === 'temp') {
    return val.toFixed(1);
  }
  if (val >= 1000) {
    return `${(val / 1000).toFixed(1)}k`;
  }
  if (val >= 100) {
    return Math.round(val).toString();
  }
  return val.toFixed(1).replace(/\.0$/, '');
}

function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length === 3) {
    return `${Number(parts[1])}/${Number(parts[2])}`;
  }
  return isoDate.slice(0, 10);
}

export const Sparkline: React.FC<SparklineProps> = ({
  points,
  metric = 'discharge',
  label,
  unit,
  strokeColor,
  height = 76,
  className = '',
}) => {
  const gradientId = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const resolvedLabel =
    label ?? (metric === 'discharge' ? '7-Day Discharge Trend' : '7-Day Water Temp Trend');
  const resolvedUnit = unit ?? (metric === 'discharge' ? 'cfs' : '°F');
  const resolvedColor =
    strokeColor ?? (metric === 'discharge' ? 'var(--accent-river)' : 'var(--accent-amber)');

  const width = 320;
  const padX = 8;
  const padTop = 10;
  const padBottom = 10;

  const stats = useMemo(() => {
    const valid = points
      .map((pt) => ({
        date: pt.date,
        value: metric === 'discharge' ? pt.dischargeCfs : pt.waterTempF,
      }))
      .filter((pt): pt is { date: string; value: number } =>
        pt.value !== null && Number.isFinite(pt.value),
      );

    if (valid.length === 0) {
      return null;
    }

    const values = valid.map((v) => v.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;

    const plotted: PlotPoint[] = valid.map((pt, index) => {
      const x =
        valid.length === 1
          ? padX + innerW / 2
          : padX + (index / (valid.length - 1)) * innerW;
      const normalized = span === 0 ? 0.5 : (pt.value - min) / span;
      const y = padTop + (1 - normalized) * innerH;
      return {
        date: pt.date,
        value: pt.value,
        x,
        y,
      };
    });

    const linePath = plotted
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      plotted.length > 1
        ? `${linePath} L ${plotted[plotted.length - 1].x.toFixed(1)} ${(height - padBottom).toFixed(1)} L ${plotted[0].x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`
        : '';

    return {
      min,
      max,
      latest: plotted[plotted.length - 1],
      first: plotted[0],
      plotted,
      linePath,
      areaPath,
    };
  }, [points, metric, height]);

  if (!stats) {
    return (
      <div
        className={`rounded-lg border px-3 py-2.5 text-xs ${className}`}
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-elevated)',
          color: 'var(--text-muted)',
        }}
      >
        <div className="flex items-center justify-between font-medium">
          <span>{resolvedLabel}</span>
          <span>No 7-day history</span>
        </div>
      </div>
    );
  }

  const activePoint =
    hoverIdx !== null && stats.plotted[hoverIdx] ? stats.plotted[hoverIdx] : stats.latest;

  return (
    <div
      className={`rounded-lg border px-3 py-2 ${className}`}
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'var(--bg-elevated)',
      }}
    >
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
          {resolvedLabel}
        </span>
        <span className="tabular-nums font-semibold" style={{ color: 'var(--text-primary)' }}>
          {formatAxisNumber(activePoint.value, metric)} {resolvedUnit}
          <span className="ml-1.5 font-normal" style={{ color: 'var(--text-muted)' }}>
            ({formatShortDate(activePoint.date)})
          </span>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible select-none"
        role="img"
        aria-label={`${resolvedLabel}: min ${formatAxisNumber(stats.min, metric)} ${resolvedUnit}, max ${formatAxisNumber(stats.max, metric)} ${resolvedUnit}`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <title>
          {`${resolvedLabel} — Min: ${formatAxisNumber(stats.min, metric)} ${resolvedUnit}, Max: ${formatAxisNumber(stats.max, metric)} ${resolvedUnit}`}
        </title>
        <defs>
          <linearGradient id={`spark-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={resolvedColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={resolvedColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Subtle reference lines */}
        <line
          x1={padX}
          y1={padTop}
          x2={width - padX}
          y2={padTop}
          stroke="var(--border-subtle)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={height - padBottom}
          x2={width - padX}
          y2={height - padBottom}
          stroke="var(--border-subtle)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {stats.areaPath && (
          <path d={stats.areaPath} fill={`url(#spark-${gradientId})`} />
        )}

        {stats.plotted.length > 1 && (
          <path
            d={stats.linePath}
            fill="none"
            stroke={resolvedColor}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Interactive point targets */}
        {stats.plotted.map((pt, index) => {
          const isSelected =
            hoverIdx === index || (hoverIdx === null && index === stats.plotted.length - 1);
          return (
            <g key={`${pt.date}-${index}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 4 : 2.2}
                fill={isSelected ? resolvedColor : 'var(--bg-surface-solid)'}
                stroke={resolvedColor}
                strokeWidth="1.5"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={12}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(index)}
                onClick={() => setHoverIdx(index)}
              >
                <title>
                  {`${formatShortDate(pt.date)}: ${formatAxisNumber(pt.value, metric)} ${resolvedUnit}`}
                </title>
              </circle>
            </g>
          );
        })}
      </svg>

      <div
        className="mt-1 flex items-center justify-between text-[11px] tabular-nums"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>
          Min {formatAxisNumber(stats.min, metric)} {resolvedUnit}
        </span>
        <span>
          {formatShortDate(stats.first.date)} – {formatShortDate(stats.latest.date)}
        </span>
        <span>
          Max {formatAxisNumber(stats.max, metric)} {resolvedUnit}
        </span>
      </div>
    </div>
  );
};

export default Sparkline;
