export function scoreColor(s: number) {
  if (s >= 55) return "text-emerald-600";
  if (s <= 45) return "text-rose-600";
  return "text-slate-700";
}

export function ResultBar({
  wins,
  draws,
  losses,
  tall = false,
}: {
  wins: number;
  draws: number;
  losses: number;
  tall?: boolean;
}) {
  const total = wins + draws + losses;
  const w = total ? (wins / total) * 100 : 0;
  const d = total ? (draws / total) * 100 : 0;
  const l = total ? (losses / total) * 100 : 0;
  return (
    <div
      className={`flex w-full overflow-hidden rounded-full bg-slate-100 ${tall ? "h-3" : "h-2.5"}`}
      title={`Перемоги ${w.toFixed(0)}% · Нічиї ${d.toFixed(0)}% · Поразки ${l.toFixed(0)}%`}
      role="img"
      aria-label={`Перемоги ${w.toFixed(0)}%, нічиї ${d.toFixed(0)}%, поразки ${l.toFixed(0)}%`}
    >
      <div className="bg-emerald-500" style={{ width: `${w}%` }} />
      <div className="bg-slate-300" style={{ width: `${d}%` }} />
      <div className="bg-rose-500" style={{ width: `${l}%` }} />
    </div>
  );
}
