import { useMemo } from "react";
import type { Period } from "../lib/core";
import { dailyLoad, formatAcc, gamesPerDay, MIN_SAMPLE, score, type PlayerGame } from "../lib/stats";
import { Notice } from "./Notice";
import { StatsTable } from "./StatsTable";

const dayFmt = new Intl.DateTimeFormat("uk", { day: "numeric", month: "short" });
const dayFmtYear = new Intl.DateTimeFormat("uk", { day: "numeric", month: "short", year: "numeric" });

/** 1 гра, 2 гри, 5 ігор */
export function gamesWord(n: number) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "гра";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "гри";
  return "ігор";
}

function InsightCard({
  title,
  tone,
  children,
}: {
  title: string;
  tone: "neutral" | "good";
  children: React.ReactNode;
}) {
  const styles =
    tone === "good" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-800";
  return (
    <div className={`min-w-0 rounded-xl border px-4 py-3 ${styles}`}>
      <div className="text-xs font-medium uppercase tracking-wide opacity-70">{title}</div>
      <div className="mt-0.5 text-sm">{children}</div>
    </div>
  );
}

export function GamesPerDayView({ games, period }: { games: PlayerGame[]; period: Period }) {
  const data = useMemo(() => dailyLoad(games), [games]);
  const perDay = useMemo(() => gamesPerDay(games, period), [games, period]);

  if (data.total === 0) {
    return <Notice tone="info" title="Немає ігор за обраними фільтрами" />;
  }

  const sweet = [...data.buckets].filter((b) => b.games >= MIN_SAMPLE).sort((a, b) => score(b) - score(a))[0] ?? null;
  const rec = data.record;
  const recDate = rec
    ? (new Date(rec.dateMs).getFullYear() === new Date().getFullYear() ? dayFmt : dayFmtYear).format(new Date(rec.dateMs))
    : "";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <InsightCard title="Середнє на день" tone="neutral">
          <div className="truncate font-semibold">
            {formatAcc(perDay.perDay)} / день{" "}
            <span className="font-normal opacity-70">за {perDay.totalDays} дн.</span>
          </div>
          <div className="text-xs opacity-70">
            {formatAcc(perDay.perActiveDay)} в активні дні ({perDay.activeDays} з {perDay.totalDays})
          </div>
        </InsightCard>
        <InsightCard title="Рекорд за день" tone="neutral">
          {rec && (
            <>
              <div className="truncate font-semibold">
                {rec.games} {gamesWord(rec.games)} · {recDate}
              </div>
              <div className="text-xs tabular-nums opacity-70">
                {rec.wins}W-{rec.draws}D-{rec.losses}L · Score {score(rec).toFixed(1)}%
              </div>
            </>
          )}
        </InsightCard>
        <InsightCard title="Оптимальний ліміт" tone={sweet ? "good" : "neutral"}>
          {sweet ? (
            <>
              <div className="truncate font-semibold">
                {sweet.label} · {score(sweet).toFixed(1)}%
              </div>
              <div className="text-xs opacity-70">
                найвищий Score % ({sweet.games} {gamesWord(sweet.games)})
              </div>
            </>
          ) : (
            <div className="opacity-70">Недостатньо даних (потрібно ≥ {MIN_SAMPLE} партій у корзині)</div>
          )}
        </InsightCard>
      </div>

      <StatsTable rows={data.buckets} groupLabel="Номер гри в дні" defaultDir="asc" groupSortLabels={["", "(зворотно)"]} />

      <p className="text-xs text-slate-400">
        Як змінюється ваша якість гри з кожною наступною партією за один день: перша й друга гра — розігрів, 11-та й далі —
        марафон. Дні рахуються за вашою таймзоною; рядки з менш ніж {MIN_SAMPLE} іграми приглушено.
      </p>
    </div>
  );
}
