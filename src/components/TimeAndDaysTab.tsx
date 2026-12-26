import { useState } from "react";
import type { Period } from "../lib/core";
import type { PlayerGame } from "../lib/stats";
import { Segmented } from "./Controls";
import { DayOfWeekView } from "./DayOfWeekView";
import { GamesPerDayView } from "./GamesPerDayView";
import { Notice } from "./Notice";
import { TimeOfDayTab } from "./TimeOfDayTab";

type View = "time" | "days" | "load";

const VIEW_OPTIONS = [
  { value: "time" as const, label: "За часом доби" },
  { value: "days" as const, label: "За днями тижня" },
  { value: "load" as const, label: "Ігор на день" },
];

function readView(): View {
  const v = new URLSearchParams(window.location.search).get("view");
  return v === "days" || v === "load" ? v : "time";
}

/** Вкладка «Час і дні»: час доби, дні тижня, ігор на день; ?view=days|load у посиланні. */
export function TimeAndDaysTab({ games, isDaily, period }: { games: PlayerGame[]; isDaily: boolean; period: Period }) {
  const [view, setView] = useState<View>(readView);

  const change = (v: View) => {
    setView(v);
    const url = new URL(window.location.href);
    if (v === "time") url.searchParams.delete("view");
    else url.searchParams.set("view", v);
    window.history.replaceState(null, "", url);
  };

  if (isDaily) {
    return (
      <Notice tone="info" title="Недоступно для заочних партій">
        У заочних партіях ходи робляться протягом днів, тож час і день завершення партії не відображають, коли ви
        насправді грали. Оберіть інший контроль часу — Rapid, Blitz чи Bullet.
      </Notice>
    );
  }

  return (
    <div className="space-y-4">
      <Segmented label="Розріз" value={view} options={VIEW_OPTIONS} onChange={change} />
      {view === "time" ? (
        <TimeOfDayTab games={games} isDaily={false} />
      ) : view === "days" ? (
        <DayOfWeekView games={games} />
      ) : (
        <GamesPerDayView games={games} period={period} />
      )}
    </div>
  );
}
