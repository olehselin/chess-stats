import { score, type Summary as SummaryData } from "../lib/stats";
import { ResultBar, scoreColor } from "./ResultBar";

function Card({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{children}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function Summary({ stats }: { stats: SummaryData }) {
  const s = score(stats);
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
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
      <div className="col-span-2 md:col-span-4">
        <ResultBar wins={stats.wins} draws={stats.draws} losses={stats.losses} tall />
      </div>
    </div>
  );
}
