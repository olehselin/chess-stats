import { avgAccuracy, formatAcc, score, type GamesPerDay, type Summary as SummaryData } from "../lib/stats";
import { ResultBar, scoreColor } from "./ResultBar";

const ACC_HINT = "Враховуються лише проаналізовані партії: Game Review на Chess.com або комп'ютерний аналіз на Lichess.";
const dateFmt = new Intl.DateTimeFormat("uk", { day: "numeric", month: "short", year: "numeric" });

function Card({
  label,
  children,
  hint,
  title,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  title?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" title={title}>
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

const PER_DAY_HINT =
  "Середня кількість партій за календарний день періоду. Для «Весь час» — від дня найдавнішої партії у вибірці до сьогодні.";

export function Summary({ stats, perDay }: { stats: SummaryData; perDay: GamesPerDay }) {
  const s = score(stats);
  const acc = avgAccuracy(stats);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Card label="Всього ігор" hint={stats.avgOwn ? `Ваш сер. рейтинг: ${stats.avgOwn}` : undefined}>
        {stats.games}
      </Card>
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
        title={PER_DAY_HINT}
        hint={`${formatAcc(perDay.perActiveDay)} в активні дні (${perDay.activeDays} з ${perDay.totalDays})`}
      >
        {formatAcc(perDay.perDay)}
        <span className="text-base font-normal text-slate-400"> / день</span>
      </Card>
      <div className="col-span-2 sm:col-span-3 lg:col-span-6">
        <ResultBar wins={stats.wins} draws={stats.draws} losses={stats.losses} tall />
      </div>
      <div className="col-span-2 sm:col-span-3 lg:col-span-6">
        <BestAccuracy best={stats.bestAccuracyGame} />
      </div>
    </div>
  );
}
