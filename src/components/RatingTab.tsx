import { useMemo, useState } from "react";
import { MIN_SAMPLE, ratingRows, type PlayerGame, type Step } from "../lib/stats";
import { Segmented } from "./Controls";
import { StatsTable } from "./StatsTable";

export function RatingTab({ games }: { games: PlayerGame[] }) {
  const [step, setStep] = useState<Step>(100);
  const rows = useMemo(() => ratingRows(games, step), [games, step]);

  return (
    <div className="space-y-4">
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
        Score = (перемоги + ½ нічиї) / ігри.
      </p>
    </div>
  );
}
