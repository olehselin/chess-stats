import { useMemo, useState } from "react";
import {
  browserTimeZone,
  formatAcc,
  MIN_SAMPLE,
  score,
  timeOfDay,
  type DayFilter,
  type PlayerGame,
  type Row,
  type Tally,
} from "../lib/stats";
import { Segmented } from "./Controls";
import { Notice } from "./Notice";
import { PerfPeakBanner, PerfTooltipLine } from "./Perf";
import { StatsTable } from "./StatsTable";

const DAY_OPTIONS = [
  { value: "all" as const, label: "Всі дні" },
  { value: "weekdays" as const, label: "Будні (Пн–Пт)" },
  { value: "weekends" as const, label: "Вихідні (Сб–Нд)" },
];

const SLOT_PHRASE: Record<string, string> = { morning: "зранку", day: "вдень", evening: "ввечері", night: "вночі" };

function Insight({ tone, title, row }: { tone: "good" | "bad"; title: string; row: Row | null }) {
  const styles =
    tone === "good" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800";
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl border px-4 py-3 ${styles}`}>
      <span className="text-xl" aria-hidden>
        {tone === "good" ? "☀" : "☁"}
      </span>
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-wide opacity-70">{title}</div>
        {row ? (
          <div className="truncate text-sm font-semibold">
            {row.label} <span className="font-normal opacity-70">{row.sublabel}</span> · {score(row).toFixed(1)}%{" "}
            <span className="font-normal opacity-70">({row.games} ігор)</span>
          </div>
        ) : (
          <div className="text-sm opacity-70">Недостатньо даних (потрібно ≥ {MIN_SAMPLE} партій у слоті)</div>
        )}
      </div>
    </div>
  );
}

function barColor(t: Tally) {
  const s = score(t);
  if (s > 55) return "bg-emerald-500";
  if (s < 45) return "bg-rose-500";
  return "bg-slate-400";
}

function HourlyChart({ hours }: { hours: Tally[] }) {
  const max = Math.max(1, ...hours.map((h) => h.games));
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Ігри по годинах</h3>
        <div className="flex gap-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> &gt;55%
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-slate-400" /> 45–55%
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> &lt;45%
          </span>
        </div>
      </div>
      <div className="flex h-32 items-end gap-[2px] sm:gap-1">
        {hours.map((h, i) => {
          const height = h.games ? Math.max(4, (h.games / max) * 100) : 0;
          const align = i < 4 ? "left-0" : i > 19 ? "right-0" : "left-1/2 -translate-x-1/2";
          return (
            <button
              key={i}
              type="button"
              aria-label={`${String(i).padStart(2, "0")}:00 — ${h.games} ігор`}
              className="group relative flex h-full flex-1 items-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <div className="absolute inset-x-0 bottom-0 h-px bg-slate-200" />
              {h.games > 0 && (
                <div
                  className={`relative w-full rounded-t-sm transition-opacity group-hover:opacity-80 ${barColor(h)}`}
                  style={{ height: `${height}%` }}
                />
              )}
              <div
                role="tooltip"
                className={`pointer-events-none absolute bottom-full z-10 mb-2 hidden w-max rounded-lg bg-slate-900 px-2.5 py-1.5 text-left text-xs text-white shadow-lg group-hover:block group-focus:block ${align}`}
              >
                <div className="font-semibold">
                  {String(i).padStart(2, "0")}:00–{String(i).padStart(2, "0")}:59
                </div>
                {h.games ? (
                  <>
                    <div>
                      {h.games} ігор · Score {score(h).toFixed(1)}%
                    </div>
                    <div className="text-slate-300">
                      {h.wins}W · {h.draws}D · {h.losses}L
                    </div>
                    {h.analyzedGames > 0 && (
                      <div className="text-slate-300">
                        Точність {formatAcc(h.accSum / h.analyzedGames)}% · {h.analyzedGames} проаналізовано
                      </div>
                    )}
                    <PerfTooltipLine t={h} />
                  </>
                ) : (
                  <div className="text-slate-300">Немає ігор</div>
                )}
              </div>
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-[2px] text-[10px] tabular-nums text-slate-400 sm:gap-1">
        {hours.map((_, i) => (
          <span key={i} className="flex-1 text-center">
            {i % 3 === 0 ? String(i).padStart(2, "0") : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

export function TimeOfDayTab({ games, isDaily }: { games: PlayerGame[]; isDaily: boolean }) {
  const [dayFilter, setDayFilter] = useState<DayFilter>("all");
  const tz = useMemo(browserTimeZone, []);
  const data = useMemo(() => timeOfDay(games, dayFilter), [games, dayFilter]);

  if (isDaily) {
    return (
      <Notice tone="info" title="Недоступно для Daily">
        У заочних партіях ходи робляться протягом днів, тож час завершення партії не відображає, коли ви насправді
        грали. Оберіть Rapid, Blitz або Bullet.
      </Notice>
    );
  }

  const eligible = data.slots.filter((s) => s.games >= MIN_SAMPLE);
  const byScore = [...eligible].sort((a, b) => score(b) - score(a));
  const best = byScore[0] ?? null;
  const worst = byScore.length >= 2 ? byScore[byScore.length - 1] : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Segmented label="Дні тижня" value={dayFilter} options={DAY_OPTIONS} onChange={setDayFilter} />
        <span className="text-xs text-slate-400">Час за вашою таймзоною: {tz}</span>
      </div>

      {data.total === 0 ? (
        <Notice tone="info" title="Немає ігор у вибрані дні">
          Спробуйте інший фільтр днів тижня або збільшіть період.
        </Notice>
      ) : (
        <>
          <PerfPeakBanner rows={data.slots} phrase={(r) => SLOT_PHRASE[r.id] ?? r.label} conj="але" />
          <div className="flex flex-col gap-3 sm:flex-row">
            <Insight tone="good" title="Найкращий час" row={best} />
            <Insight tone="bad" title="Найскладніший час" row={worst} />
          </div>
          <StatsTable rows={data.slots} groupLabel="Час доби" defaultDir="asc" groupSortLabels={["", "(зворотно)"]} />
          <HourlyChart hours={data.hours} />
          <p className="text-xs text-slate-400">
            Враховується час завершення партії. Слоти з менш ніж {MIN_SAMPLE} іграми приглушено й не беруть участі в
            інсайтах.
          </p>
        </>
      )}
    </div>
  );
}
