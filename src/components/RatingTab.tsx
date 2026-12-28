import { useMemo, useState } from "react";
import { MIN_SAMPLE, ratingRows, type PlayerGame, type Step } from "../lib/stats";
import { calculatePerformanceRating, MIN_PERF_SAMPLE, PERF_TOOLTIP } from "../lib/performance";
import { Segmented } from "./Controls";
import { DeltaBadge, PerfBanner } from "./Perf";
import { StatsTable } from "./StatsTable";

export function RatingTab({ games }: { games: PlayerGame[] }) {
  const [step, setStep] = useState<Step>(100);
  const rows = useMemo(() => ratingRows(games, step), [games, step]);
  const perf = useMemo(() => calculatePerformanceRating(games), [games]);
  const avgOpp = useMemo(() => {
    const rated = games.filter((g) => g.opponentRating > 0);
    return rated.length ? Math.round(rated.reduce((s, g) => s + g.opponentRating, 0) / rated.length) : null;
  }, [games]);

  return (
    <div className="space-y-4">
      <div title={PERF_TOOLTIP}>
        <PerfBanner>
          {perf && perf.sampleSize >= MIN_PERF_SAMPLE ? (
            <>
              <span className="text-xs font-medium uppercase tracking-wide text-indigo-900/60">Performance Rating</span>{" "}
              <b className="tabular-nums">{perf.performance}</b> <DeltaBadge delta={perf.delta} /> — так ти зіграв проти
              суперників у середньому <b className="tabular-nums">{avgOpp}</b>; твій середній рейтинг{" "}
              <span className="tabular-nums">{perf.avgUserRating}</span>
              <span className="text-xs text-indigo-900/60"> · {perf.sampleSize} парт.</span>
            </>
          ) : (
            <span className="opacity-70">Для Performance Rating потрібно ≥ {MIN_PERF_SAMPLE} партій з рейтингами.</span>
          )}
        </PerfBanner>
      </div>
      <Segmented
        label="Крок рейтингу"
        value={step}
        options={[
          { value: 100, label: "100" },
          { value: 50, label: "50" },
        ]}
        onChange={setStep}
      />
      <StatsTable rows={rows} groupLabel="Рейтинг суперника" defaultDir="desc" groupSortLabels={["↓", "↑"]} />
      <p className="text-xs text-slate-400">
        Діапазон визначається рейтингом суперника на момент партії. Рядки з менш ніж {MIN_SAMPLE} іграми приглушено.
        Score = (перемоги + ½ нічиї) / ігри. Perf — рівень гри за Ело в цьому діапазоні (дельта проти твого рейтингу в
        тих самих партіях).
      </p>
    </div>
  );
}
