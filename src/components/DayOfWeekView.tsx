import { useMemo } from "react";
import {
  avgAccuracy,
  browserTimeZone,
  dayOfWeek,
  formatAcc,
  MIN_SAMPLE,
  score,
  TIME_SLOTS,
  WEEKDAYS,
  type PlayerGame,
  type Row,
  type Tally,
} from "../lib/stats";
import { Notice } from "./Notice";
import { PerfPeakBanner, PerfTooltipLine } from "./Perf";
import { StatsTable } from "./StatsTable";

const SLOT_COLUMNS = [
  { short: "Ранок", range: "06–11" },
  { short: "День", range: "12–17" },
  { short: "Вечір", range: "18–23" },
  { short: "Ніч", range: "00–05" },
];

const DAY_PHRASE: Record<string, string> = {
  mon: "по понеділках",
  tue: "по вівторках",
  wed: "по середах",
  thu: "по четвергах",
  fri: "по пʼятницях",
  sat: "по суботах",
  sun: "по неділях",
};

function DayInsight({ tone, title, row }: { tone: "good" | "bad"; title: string; row: Row | null }) {
  const styles =
    tone === "good" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800";
  return (
    <div className={`min-w-0 rounded-xl border px-4 py-3 ${styles}`}>
      <div className="text-xs font-medium uppercase tracking-wide opacity-70">{title}</div>
      {row ? (
        <div className="mt-0.5 truncate text-sm font-semibold">
          {row.label} · {score(row).toFixed(1)}% <span className="font-normal opacity-70">({row.games} ігор)</span>
        </div>
      ) : (
        <div className="mt-0.5 text-sm opacity-70">Недостатньо даних (потрібно ≥ {MIN_SAMPLE} партій за день)</div>
      )}
    </div>
  );
}

function SideStat({ label, t, highlight }: { label: string; t: Tally; highlight: boolean }) {
  const acc = avgAccuracy(t);
  return (
    <div className={`rounded-lg px-2 py-1 ${highlight ? "bg-emerald-100 text-emerald-800" : ""}`}>
      <div className="text-[11px] opacity-70">{label}</div>
      <div className={`text-sm tabular-nums ${highlight ? "font-semibold" : "font-medium"}`}>
        {t.games ? `${score(t).toFixed(1)}%` : "—"}
      </div>
      <div className="text-[11px] tabular-nums opacity-70">
        {t.games} ігор{acc !== null && ` · точн. ${formatAcc(acc)}%`}
      </div>
    </div>
  );
}

function WeekdaysVsWeekends({ weekdays, weekends }: { weekdays: Tally; weekends: Tally }) {
  const both = weekdays.games > 0 && weekends.games > 0;
  const wd = score(weekdays);
  const we = score(weekends);
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800">
      <div className="px-1 text-xs font-medium uppercase tracking-wide text-slate-500">Будні vs Вихідні</div>
      <div className="mt-1 grid grid-cols-2 gap-1">
        <SideStat label="Будні (Пн–Пт)" t={weekdays} highlight={both && wd > we} />
        <SideStat label="Вихідні (Сб–Нд)" t={weekends} highlight={both && we > wd} />
      </div>
    </div>
  );
}

function cellColor(t: Tally) {
  if (!t.games) return "bg-slate-100 text-slate-300";
  const s = score(t);
  if (s > 55) return "bg-emerald-500 text-white";
  if (s < 45) return "bg-rose-500 text-white";
  return "bg-slate-300 text-slate-700";
}

function Heatmap({ grid }: { grid: Tally[][] }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Теплова карта: день × час доби</h3>
        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> &gt;55%
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-slate-300" /> 45–55%
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> &lt;45%
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-emerald-500 opacity-40" /> 1–2 гри
          </span>
        </div>
      </div>
      <div className="grid grid-cols-[2.25rem_repeat(4,minmax(0,1fr))] gap-1 text-xs sm:grid-cols-[3rem_repeat(4,minmax(0,1fr))] sm:gap-1.5">
        <div />
        {SLOT_COLUMNS.map((c) => (
          <div key={c.short} className="pb-1 text-center leading-tight text-slate-500">
            <div className="font-medium">{c.short}</div>
            <div className="text-[10px] tabular-nums text-slate-400">{c.range}</div>
          </div>
        ))}
        {WEEKDAYS.map((d, di) => (
          <HeatRow key={d.id} di={di} cells={grid[di]} />
        ))}
      </div>
    </div>
  );
}

function HeatRow({ di, cells }: { di: number; cells: Tally[] }) {
  const day = WEEKDAYS[di];
  return (
    <>
      <div className="flex items-center font-medium text-slate-600">{day.short}</div>
      {cells.map((t, si) => {
        const slot = TIME_SLOTS[si];
        const acc = avgAccuracy(t);
        const align = si === 0 ? "left-0" : si === 3 ? "right-0" : "left-1/2 -translate-x-1/2";
        const vertical = di < 2 ? "top-full mt-1.5" : "bottom-full mb-1.5";
        return (
          <button
            key={si}
            type="button"
            aria-label={`${day.label}, ${slot.label}: ${t.games} ігор${t.games ? `, Score ${score(t).toFixed(1)}%` : ""}`}
            className={`group relative flex h-10 items-center justify-center rounded-md font-semibold tabular-nums outline-none transition focus-visible:ring-2 focus-visible:ring-emerald-500 sm:h-11 ${cellColor(t)} ${
              t.games > 0 && t.games < 3 ? "opacity-40" : ""
            }`}
          >
            {t.games ? `${score(t).toFixed(0)}%` : "—"}
            <div
              role="tooltip"
              className={`pointer-events-none absolute z-10 hidden w-max rounded-lg bg-slate-900 px-2.5 py-1.5 text-left text-xs font-normal text-white shadow-lg group-hover:block group-focus:block ${align} ${vertical}`}
            >
              <div className="font-semibold">
                {day.label} · {slot.label} {slot.range}
              </div>
              {t.games ? (
                <>
                  <div>
                    {t.games} ігор · Score {score(t).toFixed(1)}%
                  </div>
                  <div className="text-slate-300">
                    {t.wins}W · {t.draws}D · {t.losses}L
                  </div>
                  {acc !== null && (
                    <div className="text-slate-300">
                      Точність {formatAcc(acc)}% · {t.analyzedGames} проаналізовано
                    </div>
                  )}
                  <PerfTooltipLine t={t} />
                </>
              ) : (
                <div className="text-slate-300">Немає ігор</div>
              )}
            </div>
          </button>
        );
      })}
    </>
  );
}

export function DayOfWeekView({ games }: { games: PlayerGame[] }) {
  const tz = useMemo(browserTimeZone, []);
  const data = useMemo(() => dayOfWeek(games), [games]);

  if (data.total === 0) {
    return <Notice tone="info" title="Немає ігор за обраними фільтрами" />;
  }

  const eligible = data.days.filter((d) => d.games >= MIN_SAMPLE).sort((a, b) => score(b) - score(a));
  const best = eligible[0] ?? null;
  const worst = eligible.length >= 2 ? eligible[eligible.length - 1] : null;

  return (
    <div className="space-y-4">
      <div className="text-right text-xs text-slate-400">Дні за вашою таймзоною: {tz}</div>
      <PerfPeakBanner rows={data.days} phrase={(r) => DAY_PHRASE[r.id] ?? r.label} conj="а" />
      <div className="grid gap-3 sm:grid-cols-3">
        <DayInsight tone="good" title="Найсильніший день" row={best} />
        <DayInsight tone="bad" title="Найскладніший день" row={worst} />
        <WeekdaysVsWeekends weekdays={data.weekdays} weekends={data.weekends} />
      </div>
      <StatsTable rows={data.days} groupLabel="День" defaultDir="asc" groupSortLabels={["", "(зворотно)"]} />
      <Heatmap grid={data.grid} />
      <p className="text-xs text-slate-400">
        Враховується день і час завершення партії; тиждень починається з понеділка. Дні з менш ніж {MIN_SAMPLE} іграми
        приглушено й не беруть участі в інсайтах; клітинки з 1–2 іграми напівпрозорі.
      </p>
    </div>
  );
}
