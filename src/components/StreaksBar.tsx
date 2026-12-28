import type { NormalizedGame, Outcome } from "../lib/core";
import type { Streak, Streaks } from "../lib/streaks";

const dayMonth = new Intl.DateTimeFormat("uk", { day: "numeric", month: "short" });
const dayMonthYear = new Intl.DateTimeFormat("uk", { day: "numeric", month: "short", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("uk", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

const WORDS: Record<Outcome, [string, string, string]> = {
  win: ["перемога", "перемоги", "перемог"],
  loss: ["поразка", "поразки", "поразок"],
  draw: ["нічия", "нічиї", "нічиїх"],
};

/** «14 груд.», «12–14 груд.» або «28 лист. – 3 груд.» (з роком, якщо не поточний). */
export function formatRange(startMs: number, endMs: number): string {
  const a = new Date(startMs);
  const b = new Date(endMs);
  const thisYear = new Date().getFullYear();
  const fmt = (d: Date) => (d.getFullYear() === thisYear ? dayMonth : dayMonthYear).format(d);
  if (a.toDateString() === b.toDateString()) return fmt(b);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return `${a.getDate()}–${fmt(b)}`;
  return `${fmt(a)} – ${fmt(b)}`;
}

function StreakStat({ label, streak, tone }: { label: string; streak: Streak; tone: "win" | "loss" }) {
  const color = tone === "win" ? "text-emerald-600" : "text-rose-600";
  return (
    <div className="min-w-0">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold tabular-nums ${streak.length ? color : "text-slate-300"}`}>
        {streak.length} <span className="text-sm font-normal text-slate-400">підряд</span>
      </div>
      <div className="text-xs text-slate-400">
        {streak.length && streak.startMs !== undefined && streak.endMs !== undefined
          ? formatRange(streak.startMs, streak.endMs)
          : "—"}
      </div>
    </div>
  );
}

function CurrentStreak({ current }: { current: Streaks["currentStreak"] }) {
  if (!current) return null;
  const { type, length } = current;
  const word = plural(length, ...WORDS[type]);
  const sign = type === "win" ? "+" : type === "loss" ? "−" : "";
  const style = {
    win: "bg-emerald-100 text-emerald-800 ring-emerald-200",
    loss: "bg-rose-100 text-rose-800 ring-rose-200",
    draw: "bg-slate-100 text-slate-700 ring-slate-200",
  }[type];
  return (
    <div className="min-w-0">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Поточна серія</div>
      <span className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums ring-1 ${style}`}>
        {sign}
        {length} {word}
        {length > 1 ? " підряд" : ""}
      </span>
    </div>
  );
}

const BADGE: Record<Outcome, { letter: string; label: string; className: string }> = {
  win: { letter: "W", label: "Перемога", className: "bg-emerald-500 text-white hover:bg-emerald-600" },
  draw: { letter: "D", label: "Нічия", className: "bg-slate-300 text-slate-700 hover:bg-slate-400" },
  loss: { letter: "L", label: "Поразка", className: "bg-rose-500 text-white hover:bg-rose-600" },
};

function RecentGames({ games }: { games: NormalizedGame[] }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
        Останні {games.length} {plural(games.length, "гра", "гри", "ігор")}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {games.map((g, i) => {
          const b = BADGE[g.result];
          const last = i === games.length - 1;
          const text = `${b.label} · vs ${g.opponentRating} · ${dateTime.format(new Date(g.endTimeMs))}`;
          // Підказка не має вилазити за край: першим — від лівого краю, останнім — від правого.
          const align = i < 3 ? "left-0" : i >= games.length - 3 ? "right-0" : "left-1/2 -translate-x-1/2";
          return (
            <a
              key={g.id}
              href={g.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${text}. Відкрити партію`}
              className={`group relative flex h-6 w-6 items-center sm:h-7 sm:w-7 justify-center rounded-md text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${b.className} ${
                last ? "ring-2 ring-slate-900/70 ring-offset-1" : ""
              }`}
            >
              {b.letter}
              <span
                role="tooltip"
                className={`pointer-events-none absolute bottom-full z-20 mb-1.5 hidden w-max rounded-lg bg-slate-900 px-2.5 py-1.5 text-left text-xs font-normal text-white shadow-lg group-hover:block group-focus-visible:block ${align}`}
              >
                <span className="block font-semibold">
                  {b.label}
                  {last ? " · остання" : ""}
                </span>
                <span className="block tabular-nums">vs {g.opponentRating}</span>
                <span className="block text-slate-300">{dateTime.format(new Date(g.endTimeMs))}</span>
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

/** Компактна смужка під Summary: стріки зліва, остання форма справа (на телефоні — знизу). */
export function StreaksBar({ streaks }: { streaks: Streaks }) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-start lg:justify-between">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:gap-8">
        <StreakStat label="Макс. стрік перемог" streak={streaks.longestWinStreak} tone="win" />
        <StreakStat label="Макс. стрік поразок" streak={streaks.longestLossStreak} tone="loss" />
        <CurrentStreak current={streaks.currentStreak} />
      </div>
      <RecentGames games={streaks.recentGames} />
    </div>
  );
}
