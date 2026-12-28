import { useMemo, useState } from "react";
import type { Performance } from "../lib/performance";
import { avgAccuracy, formatAcc, MIN_ACC_SAMPLE, MIN_SAMPLE, pct, perfOf, score, type Row } from "../lib/stats";
import { PerfValue, perfTitle } from "./Perf";
import { ResultBar, scoreColor } from "./ResultBar";

type SortKey = "group" | "games" | "wins" | "draws" | "losses" | "score" | "acc" | "perf";
/** Рядок разом із його Performance, щоб не рахувати бінарний пошук у кожному порівнянні. */
type PRow = Row & { p: Performance | null };
type Sort = { key: SortKey; dir: "asc" | "desc" };

const sortValue: Record<SortKey, (r: PRow) => number> = {
  group: (r) => r.order,
  games: (r) => r.games,
  wins: (r) => pct(r.wins, r.games),
  draws: (r) => pct(r.draws, r.games),
  losses: (r) => pct(r.losses, r.games),
  score: (r) => score(r),
  acc: (r) => avgAccuracy(r) ?? -1, // рядки без аналізу — в кінці при сортуванні за спаданням
  perf: (r) => r.p?.performance ?? -1,
};

function accTitle(r: Row) {
  return r.analyzedGames
    ? `Середня точність по ${r.analyzedGames} проаналізованих іграх із ${r.games}`
    : `Немає проаналізованих партій (усього ігор: ${r.games})`;
}

/** Середня точність + кількість проаналізованих партій; мала вибірка приглушена. */
function Accuracy({ r }: { r: Row }) {
  const acc = avgAccuracy(r);
  if (acc === null) return <span className="text-slate-300">—</span>;
  const small = r.analyzedGames < MIN_ACC_SAMPLE;
  return (
    <>
      <span className={small ? "text-slate-400" : "font-medium text-slate-700"}>{formatAcc(acc)}%</span>
      <span className="ml-1 text-xs text-slate-400">({r.analyzedGames})</span>
    </>
  );
}

function SortHeader({
  k,
  label,
  sort,
  onSort,
  align = "right",
}: {
  k: SortKey;
  label: string;
  sort: Sort;
  onSort: ((k: SortKey) => void) | null;
  align?: "left" | "right";
}) {
  const active = sort.key === k;
  if (!onSort) {
    return (
      <th scope="col" className={`px-3 py-2.5 font-medium ${align === "right" ? "text-right" : "text-left"}`}>
        {label}
      </th>
    );
  }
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

function GroupLabel({ r }: { r: Row }) {
  return (
    <>
      {r.icon && (
        <span className="mr-2 inline-block w-5 text-center" aria-hidden>
          {r.icon}
        </span>
      )}
      <span className="font-medium tabular-nums">{r.label}</span>
      {r.sublabel && <span className="ml-2 text-xs tabular-nums text-slate-400">{r.sublabel}</span>}
      {r.games > 0 && r.games < MIN_SAMPLE && <SmallBadge />}
    </>
  );
}

export function StatsTable({
  rows,
  groupLabel,
  defaultDir = "desc",
  groupSortLabels = ["↓", "↑"],
  externalOrder = false,
}: {
  rows: Row[];
  groupLabel: string;
  /** Напрям сортування групи за замовчуванням (рейтинг — від вищого, час — природний порядок). */
  defaultDir?: "asc" | "desc";
  groupSortLabels?: [string, string];
  /** Рядки вже впорядковані ззовні: заголовки без сортування, без мобільного селекта. */
  externalOrder?: boolean;
}) {
  const [sort, setSort] = useState<Sort>({ key: "group", dir: defaultDir });

  const withPerf = useMemo<PRow[]>(() => rows.map((r) => ({ ...r, p: perfOf(r) })), [rows]);
  const sorted = useMemo(() => {
    if (externalOrder) return withPerf;
    const fn = sortValue[sort.key];
    const m = sort.dir === "asc" ? 1 : -1;
    return [...withPerf].sort((a, b) => (fn(a) - fn(b)) * m || a.order - b.order);
  }, [withPerf, sort, externalOrder]);

  const handleSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "group" ? defaultDir : "desc" },
    );

  const onSort = externalOrder ? null : handleSort;
  const dim = (r: Row) => (r.games < MIN_SAMPLE ? "opacity-50" : "");

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Десктоп / планшет */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <SortHeader k="group" label={groupLabel} sort={sort} onSort={onSort} align="left" />
              <SortHeader k="games" label="Ігор" sort={sort} onSort={onSort} />
              <th scope="col" className="w-[22%] px-3 py-2.5 text-left font-medium">
                W / D / L
              </th>
              <SortHeader k="wins" label="Перемоги" sort={sort} onSort={onSort} />
              <SortHeader k="draws" label="Нічиї" sort={sort} onSort={onSort} />
              <SortHeader k="losses" label="Поразки" sort={sort} onSort={onSort} />
              <SortHeader k="score" label="Score" sort={sort} onSort={onSort} />
              <SortHeader k="acc" label="Точність" sort={sort} onSort={onSort} />
              <SortHeader k="perf" label="Perf" sort={sort} onSort={onSort} />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.map((r) => {
              const s = score(r);
              return (
                <tr key={r.id} className={`transition hover:bg-slate-50 ${dim(r)}`}>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <GroupLabel r={r} />
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.games}</td>
                  <td className="px-3 py-2.5">
                    <ResultBar wins={r.wins} draws={r.draws} losses={r.losses} />
                  </td>
                  <Cell n={r.wins} total={r.games} className="text-emerald-600" />
                  <Cell n={r.draws} total={r.games} className="text-slate-500" />
                  <Cell n={r.losses} total={r.games} className="text-rose-600" />
                  <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${r.games ? scoreColor(s) : "text-slate-300"}`}>
                    {r.games ? `${s.toFixed(1)}%` : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums" title={accTitle(r)}>
                    <Accuracy r={r} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums" title={perfTitle(r.p)}>
                    <PerfValue p={r.p} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Телефон */}
      <div className="md:hidden">
        <div className={`${externalOrder ? "hidden" : "flex"} items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500`}>
          <span>Сортування</span>
          <select
            value={`${sort.key}:${sort.dir}`}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(":") as [SortKey, "asc" | "desc"];
              setSort({ key, dir });
            }}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-sm text-slate-700"
          >
            <option value={`group:${defaultDir}`}>
              {groupLabel} {groupSortLabels[0]}
            </option>
            <option value={`group:${defaultDir === "desc" ? "asc" : "desc"}`}>
              {groupLabel} {groupSortLabels[1]}
            </option>
            <option value="games:desc">Кількість ігор ↓</option>
            <option value="score:desc">Score ↓</option>
            <option value="score:asc">Score ↑</option>
            <option value="acc:desc">Точність ↓</option>
            <option value="perf:desc">Perf ↓</option>
          </select>
        </div>
        <ul className="divide-y divide-slate-100">
          {sorted.map((r) => {
            const s = score(r);
            return (
              <li key={r.id} className={`px-3 py-3 ${dim(r)}`}>
                <div className="flex items-baseline justify-between">
                  <div>
                    <GroupLabel r={r} />
                  </div>
                  <div className={`font-semibold tabular-nums ${r.games ? scoreColor(s) : "text-slate-300"}`}>
                    {r.games ? `${s.toFixed(1)}%` : "—"}
                  </div>
                </div>
                <div className="mt-2">
                  <ResultBar wins={r.wins} draws={r.draws} losses={r.losses} />
                </div>
                <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs tabular-nums text-slate-500">
                  <span>
                    {r.games} ігор
                    <span className="ml-2" title={accTitle(r)}>
                      · Точн. <Accuracy r={r} />
                    </span>
                    <span className="ml-2" title={perfTitle(r.p)}>
                      · Perf <PerfValue p={r.p} />
                    </span>
                  </span>
                  <span>
                    <span className="text-emerald-600">{r.wins}W</span> · <span>{r.draws}D</span> ·{" "}
                    <span className="text-rose-600">{r.losses}L</span>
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
