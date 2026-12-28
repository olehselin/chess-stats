import { formatDelta, MIN_PERF_SAMPLE, performanceFromSamples, RELIABLE_SAMPLE, type Performance } from "../lib/performance";
import { MIN_SAMPLE, perfOf, type Row, type Tally } from "../lib/stats";

const DELTA_STYLE = {
  up: "bg-emerald-100 text-emerald-700",
  down: "bg-rose-100 text-rose-700",
  zero: "bg-slate-100 text-slate-500",
};

/** Кольоровий бейдж дельти Performance проти власного рейтингу. */
export function DeltaBadge({ delta, size = "sm" }: { delta: number; size?: "sm" | "md" }) {
  const tone = delta > 0 ? "up" : delta < 0 ? "down" : "zero";
  const sz = size === "md" ? "px-2 py-0.5 text-sm" : "px-1 py-px text-[11px]";
  return (
    <span className={`inline-block rounded font-semibold tabular-nums ${sz} ${DELTA_STYLE[tone]}`}>
      {formatDelta(delta)}
    </span>
  );
}

export function perfTitle(p: Performance | null) {
  if (!p) return "Немає партій з рейтингами";
  return `Performance ${p.performance} за ${p.sampleSize} парт.; твій середній рейтинг у них ${p.avgUserRating} (${formatDelta(p.delta)})${
    p.isReliable ? "" : ` — менше ${RELIABLE_SAMPLE} ігор, оцінка приблизна`
  }`;
}

/** Значення для таблиці: «1615 +105», мала вибірка приглушена (рядок і так напівпрозорий), без ігор — «—». */
export function PerfValue({ p }: { p: Performance | null }) {
  if (!p) return <span className="text-slate-300">—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <span className={p.isReliable ? "font-medium text-slate-700" : "text-slate-500"}>{p.performance}</span>
      <DeltaBadge delta={p.delta} />
    </span>
  );
}

/** Рядок «Performance: 1590» для тултипів графіків — лише від MIN_PERF_SAMPLE ігор. */
export function PerfTooltipLine({ t }: { t: Tally }) {
  if (t.games < MIN_PERF_SAMPLE) return null;
  const p = perfOf(t);
  if (!p) return null;
  return (
    <div className="text-slate-300">
      Performance: <span className="font-semibold text-white">{p.performance}</span> ({formatDelta(p.delta)})
    </div>
  );
}

/**
 * «Твій рейтинг 1510, але зранку ти граєш на 1615 (+105)» або, якщо пік не вищий за рейтинг,
 * «Найстабільніше ти граєш вдень: рівень 1495». Лише групи з ≥ MIN_SAMPLE партій.
 */
export function PerfPeakBanner({
  rows,
  phrase,
  conj,
}: {
  rows: Row[];
  /** «зранку», «по суботах» */
  phrase: (r: Row) => string;
  /** «але» / «а» */
  conj: string;
}) {
  const overall = performanceFromSamples(rows.flatMap((r) => r.perf));
  let peak: { r: Row; p: Performance } | null = null;
  for (const r of rows) {
    if (r.games < MIN_SAMPLE) continue;
    const p = perfOf(r);
    if (p && (!peak || p.performance > peak.p.performance)) peak = { r, p };
  }
  if (!overall || !peak) {
    return (
      <PerfBanner>
        <span className="opacity-70">Для порівняння Performance потрібно ≥ {MIN_SAMPLE} партій хоча б в одній групі.</span>
      </PerfBanner>
    );
  }
  const base = overall.avgUserRating;
  const diff = peak.p.performance - base;
  return (
    <PerfBanner>
      {diff > 0 ? (
        <>
          Твій рейтинг <b className="tabular-nums">{base}</b>, {conj} {phrase(peak.r)} ти граєш на{" "}
          <b className="tabular-nums">{peak.p.performance}</b> <DeltaBadge delta={diff} />
        </>
      ) : (
        <>
          Найстабільніше ти граєш {phrase(peak.r)}: рівень <b className="tabular-nums">{peak.p.performance}</b>{" "}
          <DeltaBadge delta={diff} />
        </>
      )}
      <span className="ml-1 text-xs text-indigo-900/60">
        · Performance за {peak.p.sampleSize} парт.
      </span>
    </PerfBanner>
  );
}

/** Інсайт-рядок з людяним формулюванням. */
export function PerfBanner({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
      <span className="mt-px text-base leading-none text-indigo-500" aria-hidden>
        ◆
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
