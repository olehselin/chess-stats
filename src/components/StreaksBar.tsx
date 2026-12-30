import type { NormalizedGame, Outcome } from "../lib/core";
import { formatAcc } from "../lib/stats";
import type { Streak, Streaks, UnbeatenStats, UnbeatenStreak } from "../lib/streaks";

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

const UNBEATEN_HINT =
  "Найдовша серія партій підряд без жодної поразки (перемоги + нічиї). Переривається лише поразкою.";

/** «7W · 2D», «тільки перемоги», «тільки нічиї» */
function composition(s: UnbeatenStreak) {
  if (s.draws === 0) return "тільки перемоги";
  if (s.wins === 0) return "тільки нічиї";
  return `${s.wins}W · ${s.draws}D`;
}

function UnbeatenStat({ streak, stats }: { streak: UnbeatenStreak; stats: UnbeatenStats }) {
  return (
    <div className="min-w-0 cursor-help" title={UNBEATEN_HINT}>
      <div className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
        Без поразок
        <span className="text-[11px] normal-case text-slate-400" aria-hidden>
          ⓘ
        </span>
      </div>
      <div className={`mt-0.5 text-lg font-semibold tabular-nums ${streak.count ? "text-sky-600" : "text-slate-300"}`}>
        {streak.count}{" "}
        <span className="text-sm font-normal text-slate-400">
          {plural(streak.count, "гра", "гри", "ігор")} підряд
        </span>
      </div>
      <div className="text-xs text-slate-400">
        {streak.count && streak.startMs !== undefined && streak.endMs !== undefined
          ? `${composition(streak)} · ${formatRange(streak.startMs, streak.endMs)}`
          : "—"}
      </div>
      {stats.total > 0 && (
        <div className="mt-1 text-xs tabular-nums text-sky-700">
          Не програно: {formatAcc(stats.unbeatenRate)}%{" "}
          <span className="text-slate-400">
            ({stats.unbeatenCount} з {stats.total})
          </span>
        </div>
      )}
    </div>
  );
}

function CurrentStreak({
  current,
  unbeaten,
  stats,
}: {
  current: Streaks["currentStreak"];
  unbeaten: Streaks["currentUnbeatenStreak"];
  stats: UnbeatenStats;
}) {
  if (!current) return null;
  const { type, length } = current;
  const flawless = stats.total >= 3 && stats.unbeatenCount === stats.total;
  // Нічиї всередині серії: без поразок довше, ніж поточна серія перемог.
  const showUnbeaten = !flawless && unbeaten.count >= 2 && unbeaten.count > (type === "win" ? length : 0);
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
      {showUnbeaten && (
        <div className="mt-1 text-xs tabular-nums text-sky-700">· {unbeaten.count} без поразок</div>
      )}
      {flawless && (
        <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 ring-1 ring-sky-200">
          ✦ Без поразок за період
        </div>
      )}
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
    <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="shrink-0 text-xs font-medium uppercase tracking-wide text-slate-500">
        Останні {games.length} {plural(games.length, "гра", "гри", "ігор")}
      </div>
      <div className="flex flex-wrap gap-1">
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

/** Компактна картка під Summary: чотири показники серій, під ними — остання форма. */
export function StreaksBar({ streaks }: { streaks: Streaks }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:gap-6">
        <StreakStat label="Макс. стрік перемог" streak={streaks.longestWinStreak} tone="win" />
        <StreakStat label="Макс. стрік поразок" streak={streaks.longestLossStreak} tone="loss" />
        <UnbeatenStat streak={streaks.longestUnbeatenStreak} stats={streaks.unbeatenStats} />
        <CurrentStreak
          current={streaks.currentStreak}
          unbeaten={streaks.currentUnbeatenStreak}
          stats={streaks.unbeatenStats}
        />
      </div>
      <div className="mt-4 border-t border-slate-100 pt-3">
        <RecentGames games={streaks.recentGames} />
      </div>
    </div>
  );
}
