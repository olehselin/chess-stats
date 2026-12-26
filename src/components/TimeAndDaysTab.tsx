import { useState } from "react";
import type { PlayerGame } from "../lib/stats";
import { Segmented } from "./Controls";
import { DayOfWeekView } from "./DayOfWeekView";
import { Notice } from "./Notice";
import { TimeOfDayTab } from "./TimeOfDayTab";

type View = "time" | "days";

const VIEW_OPTIONS = [
  { value: "time" as const, label: "За часом доби" },
  { value: "days" as const, label: "За днями тижня" },
];

function readView(): View {
  return new URLSearchParams(window.location.search).get("view") === "days" ? "days" : "time";
}

/** Вкладка «Час і дні»: перемикач між часом доби та днями тижня; ?view=days у посиланні. */
export function TimeAndDaysTab({ games, isDaily }: { games: PlayerGame[]; isDaily: boolean }) {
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
      {view === "time" ? <TimeOfDayTab games={games} isDaily={false} /> : <DayOfWeekView games={games} />}
    </div>
  );
}
