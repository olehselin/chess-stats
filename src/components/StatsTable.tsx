import { useMemo, useState } from "react";
import { pct, score, type Bucket } from "../lib/stats";
import { ResultBar, scoreColor } from "./ResultBar";

const MIN_SAMPLE = 5;

type SortKey = "range" | "games" | "wins" | "draws" | "losses" | "score";

const sortValue: Record<SortKey, (b: Bucket) => number> = {
  range: (b) => b.from,
  games: (b) => b.games,
  wins: (b) => pct(b.wins, b.games),
  draws: (b) => pct(b.draws, b.games),
  losses: (b) => pct(b.losses, b.games),
  score: (b) => score(b),
};

function SortHeader({
  k,
  label,
  sort,
  onSort,
  align = "right",
}: {
  k: SortKey;
  label: string;
  sort: { key: SortKey; dir: "asc" | "desc" };
  onSort: (k: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = sort.key === k;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      className={`px-3 py-2.5 font-medium ${align === "right" ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={`inline-flex items-center gap-1 hover:text-slate-900 ${active ? "text-slate-900" : ""}`}
      >
        {label}
        <span className={`text-[10px] ${active ? "opacity-100" : "opacity-30"}`}>
          {active && sort.dir === "asc" ? "▲" : "▼"}
        </span>
      </button>
    </th>
  );
}

function Cell({ n, total, className }: { n: number; total: number; className: string }) {
  return (
    <td className="px-3 py-2.5 text-right tabular-nums">
      <span className={`font-medium ${className}`}>{n}</span>
      <span className="ml-1.5 text-xs text-slate-400">{pct(n, total).toFixed(0)}%</span>
    </td>
  );
}

function SmallBadge() {
  return (
    <span
      className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
      title={`Менше ${MIN_SAMPLE} ігор — статистика ненадійна`}
    >
      мала вибірка
    </span>
  );
}

export function StatsTable({ buckets }: { buckets: Bucket[] }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "range", dir: "desc" });

  const rows = useMemo(() => {
    const fn = sortValue[sort.key];
    const m = sort.dir === "asc" ? 1 : -1;
    return [...buckets].sort((a, b) => (fn(a) - fn(b)) * m || b.from - a.from);
  }, [buckets, sort]);

  const onSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Десктоп / планшет */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <SortHeader k="range" label="Рейтинг суперника" sort={sort} onSort={onSort} align="left" />
              <SortHeader k="games" label="Ігор" sort={sort} onSort={onSort} />
              <th scope="col" className="w-[22%] px-3 py-2.5 text-left font-medium">
                W / D / L
              </th>
              <SortHeader k="wins" label="Перемоги" sort={sort} onSort={onSort} />
              <SortHeader k="draws" label="Нічиї" sort={sort} onSort={onSort} />
              <SortHeader k="losses" label="Поразки" sort={sort} onSort={onSort} />
              <SortHeader k="score" label="Score" sort={sort} onSort={onSort} />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((b) => {
              const small = b.games < MIN_SAMPLE;
              const s = score(b);
              return (
                <tr key={b.from} className={`transition hover:bg-slate-50 ${small ? "opacity-50" : ""}`}>
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium tabular-nums">
                    {b.from}–{b.to}
                    {small && <SmallBadge />}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{b.games}</td>
                  <td className="px-3 py-2.5">
                    <ResultBar wins={b.wins} draws={b.draws} losses={b.losses} />
                  </td>
                  <Cell n={b.wins} total={b.games} className="text-emerald-600" />
                  <Cell n={b.draws} total={b.games} className="text-slate-500" />
                  <Cell n={b.losses} total={b.games} className="text-rose-600" />
                  <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${scoreColor(s)}`}>
                    {s.toFixed(1)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Телефон */}
      <div className="md:hidden">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
          <span>Сортування</span>
          <select
            value={`${sort.key}:${sort.dir}`}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(":") as [SortKey, "asc" | "desc"];
              setSort({ key, dir });
            }}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-sm text-slate-700"
          >
            <option value="range:desc">Рейтинг ↓</option>
            <option value="range:asc">Рейтинг ↑</option>
            <option value="games:desc">Кількість ігор ↓</option>
            <option value="score:desc">Score ↓</option>
            <option value="score:asc">Score ↑</option>
          </select>
        </div>
        <ul className="divide-y divide-slate-100">
          {rows.map((b) => {
            const small = b.games < MIN_SAMPLE;
            const s = score(b);
            return (
              <li key={b.from} className={`px-3 py-3 ${small ? "opacity-50" : ""}`}>
                <div className="flex items-baseline justify-between">
                  <div className="font-medium tabular-nums">
                    {b.from}–{b.to}
                    {small && <SmallBadge />}
                  </div>
                  <div className={`font-semibold tabular-nums ${scoreColor(s)}`}>{s.toFixed(1)}%</div>
                </div>
                <div className="mt-2">
                  <ResultBar wins={b.wins} draws={b.draws} losses={b.losses} />
                </div>
                <div className="mt-1.5 flex justify-between text-xs tabular-nums text-slate-500">
                  <span>{b.games} ігор</span>
                  <span>
                    <span className="text-emerald-600">{b.wins}W</span> ·{" "}
                    <span>{b.draws}D</span> · <span className="text-rose-600">{b.losses}L</span>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
