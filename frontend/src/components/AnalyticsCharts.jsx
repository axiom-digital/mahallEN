import React from 'react';
import { extractCategoryScores, normalizeScoreValue } from '../scoring.mjs';

const SHORT_RADAR_LABELS = {
  cost_affordability: 'Maliyet',
  social_life: 'Sosyal Yaşam',
  safety: 'Güvenlik',
  disaster_resilience: 'Deprem',
  transportation: 'Ulaşım',
};

export function getScoreToneColors(score) {
  const valid = normalizeScoreValue(score);
  if (valid === null) {
    return {
      stroke: '#b5b6a8',
      bar: 'bg-[#b5b6a8]',
      badge: 'border-[#b5b5a8] bg-[#ecebe0] text-[#55594d]',
      text: 'text-[#55594d]',
    };
  }
  if (valid >= 70) {
    return {
      stroke: '#2e523c',
      bar: 'bg-[#2e523c]',
      badge: 'border-[#9fb3a4] bg-[#e9f0ea] text-[#23392e]',
      text: 'text-[#23392e]',
    };
  }
  if (valid >= 50) {
    return {
      stroke: '#3d4538',
      bar: 'bg-[#3d4538]',
      badge: 'border-[#b5b5a8] bg-[#f4f2ea] text-[#20221e]',
      text: 'text-[#20221e]',
    };
  }
  if (valid >= 35) {
    return {
      stroke: '#d46528',
      bar: 'bg-[#d46528]',
      badge: 'border-[#d6b898] bg-[#f8efe3] text-[#7a3714]',
      text: 'text-[#7a3714]',
    };
  }
  return {
    stroke: '#b83d1e',
    bar: 'bg-[#b83d1e]',
    badge: 'border-[#d9a89a] bg-[#faece8] text-[#852712]',
    text: 'text-[#852712]',
  };
}

export function RadialScoreRing({ score, size = 136, strokeWidth = 10, testId = 'overall-score' }) {
  const valid = normalizeScoreValue(score);
  const colors = getScoreToneColors(valid);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = valid !== null ? (valid / 100) * circumference : 0;
  const dashOffset = circumference - progress;

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={strokeWidth}
          strokeDasharray={valid === null ? '4 5' : undefined}
        />
        {valid !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={colors.stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={valid === 0 ? circumference - 2 : dashOffset}
            className="transition-all duration-500 ease-out"
          />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <strong
          data-testid={testId}
          className={`font-mono tabular-nums tracking-tight text-slate-900 ${
            size >= 120 ? 'text-3xl font-semibold' : 'text-xl font-semibold'
          }`}
        >
          {valid !== null ? valid : '—'}
          <small className="ml-0.5 text-xs font-normal text-slate-400">/100</small>
        </strong>
      </div>
    </div>
  );
}

export function ConfidencePill({ meta, categoryKey, rentMode, testId, compact = false, plain = false }) {
  if (!meta || !(meta.sample_count > 0)) return null;

  const unitMap = {
    rent_cost: rentMode === 'market_index' ? 'endeks' : 'ilan',
    cost_affordability: rentMode === 'market_index' ? 'endeks' : 'ilan',
    social_life: 'mekân',
    transportation: 'hat',
    safety_news: 'haber',
    safety: 'haber',
    earthquake_hazard: 'grid',
    disaster_resilience: 'grid',
  };
  const isHazard = categoryKey === 'earthquake_hazard' || categoryKey === 'disaster_resilience';
  const unit = unitMap[categoryKey] || 'kayıt';
  const countText = isHazard
    ? compact
      ? 'PGA gridi'
      : 'Akademik PGA'
    : `${meta.sample_count} ${unit}`;

  const label = compact
    ? `${countText}${meta.confidence === 'low' ? ' · Sınırlı' : ''}`
    : meta.confidence_label
      ? `${countText} · ${meta.confidence_label}`
      : countText;

  if (plain) return <small title={meta.confidence_label || undefined}>{label}</small>;

  const level = meta.confidence || 'low';
  const toneClass =
    level === 'high'
      ? 'border-[#9fb3a4] bg-[#e9f0ea] text-[#23392e]'
      : level === 'medium'
        ? 'border-[#b5b5a8] bg-[#ecebe0] text-[#3e4238]'
        : 'border-[#d6b898] bg-[#f6ece0] text-[#7a3714]';

  return (
    <span
      data-testid={testId}
      className={`inline-flex w-fit items-center rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider leading-tight ${toneClass}`}
    >
      {label}
    </span>
  );
}

export function RadarComparisonChart({ primary, secondary = null, size = 300 }) {
  const padX = 76;
  const padY = 42;
  const vbWidth = size + padX * 2;
  const vbHeight = size + padY * 2;
  const cx = vbWidth / 2;
  const cy = vbHeight / 2;
  const maxR = size * 0.42;

  const primaryAxes = extractCategoryScores(primary?.scores);
  const secondaryAxes = secondary ? extractCategoryScores(secondary?.scores) : null;
  const rings = [25, 50, 75, 100];

  const polarPoint = (axisIndex, ratio) => {
    const angle = (-Math.PI / 2) + (axisIndex * 2 * Math.PI) / 5;
    return {
      x: cx + maxR * ratio * Math.cos(angle),
      y: cy + maxR * ratio * Math.sin(angle),
      angle,
    };
  };

  const buildShape = (axes) => {
    if (!axes) return { polygonPoints: '', vertices: [], hasMissing: false };
    const vertices = axes.map((item, idx) => {
      if (item.value === null) return { ...item, valid: false, x: cx, y: cy };
      const pt = polarPoint(idx, item.value / 100);
      return { ...item, valid: true, x: pt.x, y: pt.y };
    });
    const validVertices = vertices.filter((v) => v.valid);
    const polygonPoints =
      validVertices.length >= 3
        ? validVertices.map((v) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ')
        : '';
    return {
      polygonPoints,
      validVertices,
      vertices,
      hasMissing: validVertices.length < vertices.length,
    };
  };

  const pShape = buildShape(primaryAxes);
  const sShape = buildShape(secondaryAxes);
  const anyMissing = pShape.hasMissing || (sShape && sShape.hasMissing);

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${vbWidth} ${vbHeight}`}
        className="w-full max-w-[420px] select-none overflow-visible"
        role="img"
        aria-label={
          secondary
            ? `${primary?.label || '1. Mahalle'} ve ${secondary?.label || '2. Mahalle'} 5 boyutlu radar karşılaştırması`
            : `${primary?.label || 'Mahalle'} 5 boyutlu kategori radar grafiği`
        }
      >
        {/* Concentric pentagon grid rings */}
        {rings.map((ring) => {
          const pts = primaryAxes
            .map((_, idx) => {
              const p = polarPoint(idx, ring / 100);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill={ring === 100 ? '#f4f2ea' : 'none'}
              fillOpacity={ring === 100 ? 0.7 : 0}
              stroke="#c6c7ba"
              strokeWidth={1}
            />
          );
        })}

        {/* Radial spoke lines & ring ticks */}
        {primaryAxes.map((axis, idx) => {
          const outer = polarPoint(idx, 1);
          return (
            <line
              key={axis.key}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="#c6c7ba"
              strokeWidth={1}
            />
          );
        })}

        {rings.map((ring) => (
          <text
            key={`tick-${ring}`}
            x={cx + 4}
            y={cy - (maxR * ring) / 100 + 3}
            className="fill-[#7c7f72] font-mono text-[9px]"
          >
            {ring}
          </text>
        ))}

        {/* Secondary polygon (Terracotta) */}
        {sShape.polygonPoints && (
          <polygon
            points={sShape.polygonPoints}
            fill="#cb4821"
            fillOpacity={0.14}
            stroke="#cb4821"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        )}
        {sShape.validVertices?.length === 2 && (
          <line
            x1={sShape.validVertices[0].x}
            y1={sShape.validVertices[0].y}
            x2={sShape.validVertices[1].x}
            y2={sShape.validVertices[1].y}
            stroke="#cb4821"
            strokeWidth={2}
          />
        )}

        {/* Primary polygon (Station Forest) */}
        {pShape.polygonPoints && (
          <polygon
            points={pShape.polygonPoints}
            fill="#2e523c"
            fillOpacity={0.18}
            stroke="#2e523c"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        )}
        {pShape.validVertices?.length === 2 && (
          <line
            x1={pShape.validVertices[0].x}
            y1={pShape.validVertices[0].y}
            x2={pShape.validVertices[1].x}
            y2={pShape.validVertices[1].y}
            stroke="#2e523c"
            strokeWidth={2}
          />
        )}

        {/* Vertex markers */}
        {sShape.validVertices?.map((v) => (
          <circle
            key={`s-${v.key}`}
            cx={v.x}
            cy={v.y}
            r={4}
            fill="#cb4821"
            stroke="#fbfaf2"
            strokeWidth={1.5}
          />
        ))}
        {pShape.validVertices?.map((v) => (
          <circle
            key={`p-${v.key}`}
            cx={v.x}
            cy={v.y}
            r={4}
            fill="#2e523c"
            stroke="#fbfaf2"
            strokeWidth={1.5}
          />
        ))}

        {/* Axis labels + live scores */}
        {primaryAxes.map((axis, idx) => {
          const labelPt = polarPoint(idx, 1.2);
          const cos = Math.cos(labelPt.angle);
          const textAnchor = cos > 0.25 ? 'start' : cos < -0.25 ? 'end' : 'middle';
          const secVal = secondaryAxes?.[idx]?.value ?? null;
          return (
            <g key={`lbl-${axis.key}`}>
              <text
                x={labelPt.x}
                y={labelPt.y - 4}
                textAnchor={textAnchor}
                className="fill-[#20221e] font-mono text-[10.5px] font-semibold uppercase"
              >
                {SHORT_RADAR_LABELS[axis.key] || axis.label}
              </text>
              <text
                x={labelPt.x}
                y={labelPt.y + 11}
                textAnchor={textAnchor}
                className="font-mono text-[11px] font-bold tabular-nums"
              >
                <tspan fill={axis.value !== null ? '#2e523c' : '#8c8f82'}>
                  {axis.value !== null ? axis.value : '—'}
                </tspan>
                {secondary && (
                  <>
                    <tspan fill="#b5b5a8"> / </tspan>
                    <tspan fill={secVal !== null ? '#cb4821' : '#8c8f82'}>
                      {secVal !== null ? secVal : '—'}
                    </tspan>
                  </>
                )}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legend + honest null-axis note */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-4 font-mono text-[11px] text-[#55594d]">
        {primary?.label && (
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#20221e]">
            <span className="h-2.5 w-2.5 bg-[#2e523c]" aria-hidden="true" />
            {primary.label}
          </span>
        )}
        {secondary?.label && (
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#20221e]">
            <span className="h-2.5 w-2.5 bg-[#cb4821]" aria-hidden="true" />
            {secondary.label}
          </span>
        )}
        {anyMissing && (
          <span className="text-[10.5px] text-[#66695d]">
            Eksik (—) eksenler grafiğe 0 olarak eklenmez.
          </span>
        )}
      </div>
    </div>
  );
}

export function RentRangeBar({ min, median, max, userBudget = null }) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= 0) return null;
  const candidates = [min, max, median, userBudget].filter(Number.isFinite);
  const rawMin = Math.min(...candidates);
  const rawMax = Math.max(...candidates);
  const span = Math.max(rawMax - rawMin, max * 0.25, 2000);
  const domainMin = Math.max(0, rawMin - span * 0.12);
  const domainMax = rawMax + span * 0.12;
  const pct = (val) => Math.max(0, Math.min(100, ((val - domainMin) / (domainMax - domainMin)) * 100));

  const leftPct = pct(min);
  const rightPct = pct(max);
  const widthPct = Math.max(2, rightPct - leftPct);
  const medianPct = Number.isFinite(median) ? pct(median) : null;
  const budgetPct = Number.isFinite(userBudget) ? pct(userBudget) : null;

  const fmt = (val) => `${Number(val).toLocaleString('tr-TR')} TL`;

  return (
    <div className="rounded-[3px] border border-[#b5b5a8] bg-[#fbfaf2] p-4">
      <div className="mb-2 flex items-center justify-between font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#55594d]">
        <span>FİYAT ARALIĞI CETVELİ</span>
        <span className="tabular-nums text-[#20221e]">
          {min === max ? fmt(min) : `${fmt(min)} – ${fmt(max)}`}
        </span>
      </div>

      <div
        className="relative my-4 h-3.5 w-full rounded-[2px] border border-[#b5b5a8] bg-[#e6e5d8]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to right, rgba(32,34,30,0.14) 0 1px, transparent 1px 10%)',
        }}
      >
        <div
          className="absolute top-0 bottom-0 bg-[#23392e]/85"
          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
        />
        {medianPct !== null && (
          <div
            className="absolute -top-1.5 h-6 w-1 -translate-x-1/2 bg-[#fd642d] shadow-sm"
            style={{ left: `${medianPct}%` }}
            title={`Medyan: ${fmt(median)}`}
          />
        )}
        {budgetPct !== null && (
          <div
            className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 border border-[#f4f2ea] bg-[#20221e]"
            style={{ left: `${budgetPct}%` }}
            title={`Bütçen: ${fmt(userBudget)}`}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#4c5044]">
        {medianPct !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-1.5 bg-[#fd642d]" />
            MEDYAN: <strong className="tabular-nums text-[#20221e]">{fmt(median)}</strong>
          </span>
        )}
        {budgetPct !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-1.5 bg-[#20221e]" />
            BÜTÇEN: <strong className="tabular-nums text-[#20221e]">{fmt(userBudget)}</strong>
          </span>
        )}
      </div>
    </div>
  );
}

export function PgaHazardGauge({ pgaValue }) {
  if (!Number.isFinite(pgaValue)) return null;
  const maxScale = 0.6;
  const pct = Math.max(2, Math.min(98, (pgaValue / maxScale) * 100));

  return (
    <div className="rounded-[3px] border border-[#b5b5a8] bg-[#f4f2ea] p-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#55594d]">
            MODELLENEN PİK YER İVMESİ (PGA)
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <strong className="font-mono text-2xl font-bold tabular-nums text-[#20221e]">
              {pgaValue} g
            </strong>
            <span className="font-mono text-[10.5px] text-[#55594d]">50 YILDA %10 AŞILMA</span>
          </div>
        </div>
        <span className="rounded-[2px] border border-[#b5b5a8] bg-[#fbfaf2] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#4a4e40]">
          AKADEMİK GRİD
        </span>
      </div>

      <div className="relative mt-4">
        <div
          className="h-2.5 w-full rounded-[1px]"
          style={{
            background: 'linear-gradient(90deg, #3b6047 0%, #c98a2c 45%, #cb4821 80%, #7d2313 100%)',
          }}
        />
        <div
          className="absolute -top-1.5 h-5 w-1.5 -translate-x-1/2 border border-[#fbfaf2] bg-[#171a16]"
          style={{ left: `${pct}%` }}
        />
      </div>

      <div className="mt-2 flex justify-between font-mono text-[10px] text-[#55594d]">
        <span>0.0 g (DÜŞÜK)</span>
        <span>0.2 g</span>
        <span>0.4 g</span>
        <span>0.6 g+ (YÜKSEK)</span>
      </div>
    </div>
  );
}
