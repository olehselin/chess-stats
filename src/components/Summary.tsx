import {
  avgAccuracy,
  formatAcc,
  gamesWord,
  perDayCaption,
  perDayTooltip,
  perDayValue,
  perfOf,
  score,
  type GamesPerDay,
  type Summary as SummaryData,
} from "../lib/stats";
import { MIN_PERF_SAMPLE, PERF_TOOLTIP } from "../lib/performance";
import { DeltaBadge } from "./Perf";
import { ResultBar, scoreColor } from "./ResultBar";

const ACC_HINT = "Враховуються лише проаналізовані партії: Game Review на Chess.com або комп'ютерний аналіз на Lichess.";
const dateFmt = new Intl.DateTimeFormat("uk", { day: "numeric", month: "short", year: "numeric" });

function Card({
  label,
  children,
  hint,
  title,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  title?: string;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`} title={title}>
      <div className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
        {title && (
          <span className="cursor-help text-[11px] normal-case text-slate-400" aria-hidden>
            ⓘ
          </span>
        )}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{children}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

const OUTCOME = {
  win: { letter: "W", label: "перемога", className: "bg-emerald-100 text-emerald-700" },
  draw: { letter: "D", label: "нічия", className: "bg-slate-100 text-slate-600" },
  loss: { letter: "L", label: "поразка", className: "bg-rose-100 text-rose-700" },
} as const;

function BestAccuracy({ best }: { best: SummaryData["bestAccuracyGame"] }) {
  if (!best) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
        <span className="text-lg" aria-hidden>
          ✦
        </span>
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-400">Найчистіша партія</div>
          Немає проаналізованих ігор за цей період
        </div>
      </div>
    );
  }
  const o = OUTCOME[best.result];
  return (
    <a
      href={best.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 transition hover:border-emerald-300 hover:bg-emerald-100/70"
      title="Відкрити партію"
    >
      <span className="text-lg text-emerald-600" aria-hidden>
        ✦
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium uppercase tracking-wide text-emerald-800/70">Найчистіша партія</div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-emerald-900">
          <span className="text-xl font-semibold tabular-nums">{formatAcc(best.userAccuracy)}%</span>
          <span className="tabular-nums">vs {best.opponentRating}</span>
          <span
            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${o.className}`}
            title={o.label}
            aria-label={o.label}
          >
            {o.letter}
          </span>
          <span className="text-emerald-800/70">{dateFmt.format(new Date(best.endTimeMs))}</span>
        </div>
      </div>
      <span className="shrink-0 text-sm font-medium text-emerald-700 group-hover:underline">
        <span className="hidden sm:inline">Відкрити партію </span>↗
      </span>
    </a>
  );
}

export function Summary({ stats, perDay }: { stats: SummaryData; perDay: GamesPerDay }) {
  const s = score(stats);
  const acc = avgAccuracy(stats);
  const perf = perfOf(stats);
  const showPerf = perf !== null && perf.sampleSize >= MIN_PERF_SAMPLE;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Card
        label="Performance Rating"
        title={PERF_TOOLTIP}
        className="col-span-2"
        hint={
          perf
            ? `твій середній рейтинг: ${perf.avgUserRating}${showPerf ? ` · ${perf.sampleSize} ${gamesWord(perf.sampleSize)}` : ` · потрібно ≥ ${MIN_PERF_SAMPLE} гри`}`
            : "немає партій з рейтингами"
        }
      >
        {showPerf ? (
          <span className="inline-flex items-center gap-2">
            {perf.performance}
            <DeltaBadge delta={perf.delta} size="md" />
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        )}
      </Card>
      <Card label="Всього ігор">{stats.games}</Card>
      <Card label="W / D / L">
        <span className="text-emerald-600">{stats.wins}</span>
        <span className="text-slate-300"> / </span>
        <span className="text-slate-500">{stats.draws}</span>
        <span className="text-slate-300"> / </span>
        <span className="text-rose-600">{stats.losses}</span>
      </Card>
      <Card label="Score %">
        <span className={scoreColor(s)}>{s.toFixed(1)}%</span>
      </Card>
      <Card label="Сер. рейтинг суперника">{stats.avgOpponent ?? "—"}</Card>
      <Card
        label="Середня точність"
        title={ACC_HINT}
        hint={`по ${stats.analyzedGames} з ${stats.games} ігор`}
      >
        {acc === null ? <span className="text-slate-300">—</span> : `${formatAcc(acc)}%`}
      </Card>
      <Card
        label="Ігор на день"
        title={perDayTooltip(perDay)}
        hint={perDayCaption(perDay)}
      >
        {perDayValue(perDay)}
        <span className="text-base font-normal text-slate-400"> / день</span>
      </Card>
      <div className="col-span-2 sm:col-span-4">
        <ResultBar wins={stats.wins} draws={stats.draws} losses={stats.losses} tall />
      </div>
      <div className="col-span-2 sm:col-span-4">
        <BestAccuracy best={stats.bestAccuracyGame} />
      </div>
    </div>
  );
}
