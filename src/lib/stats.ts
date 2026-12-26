import { periodStartMs, type Game, type Period } from "./api";

export type Outcome = "win" | "draw" | "loss";
export type TimeClass = "rapid" | "blitz" | "bullet" | "daily";
export type ColorFilter = "all" | "white" | "black";
export type Step = 50 | 100;
export type DayFilter = "all" | "weekdays" | "weekends";

/** Спільні фільтри для всіх вкладок. */
export interface Filters {
  period: Period;
  timeClass: TimeClass;
  color: ColorFilter;
  ratedOnly: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  period: "30d",
  timeClass: "rapid",
  color: "all",
  ratedOnly: true,
};

export const MIN_SAMPLE = 5;

const DRAW_RESULTS = new Set([
  "agreed",
  "repetition",
  "stalemate",
  "insufficient",
  "50move",
  "timevsinsufficient",
]);

export function toOutcome(result: string): Outcome {
  if (result === "win") return "win";
  if (DRAW_RESULTS.has(result)) return "draw";
  return "loss";
}

export interface Tally {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  /** Скільки партій мають Game Review (валідну точність). */
  analyzedGames: number;
  /** Сума точності по проаналізованих партіях. */
  accSum: number;
}

export const emptyTally = (): Tally => ({ games: 0, wins: 0, draws: 0, losses: 0, analyzedGames: 0, accSum: 0 });

/** Мінімум проаналізованих партій, щоб середня точність не вважалась малою вибіркою. */
export const MIN_ACC_SAMPLE = 3;

export function isValidAccuracy(acc: unknown): acc is number {
  return typeof acc === "number" && !Number.isNaN(acc) && acc > 0;
}

export function addGame(t: Tally, g: Pick<PlayerGame, "outcome" | "accuracy">) {
  t.games++;
  if (g.outcome === "win") t.wins++;
  else if (g.outcome === "draw") t.draws++;
  else t.losses++;
  // Партії без Game Review у середнє не входять (і не рахуються як 0%).
  if (g.accuracy !== null) {
    t.analyzedGames++;
    t.accSum += g.accuracy;
  }
}

/** Відсоток з 1 знаком, округлення «як у школі» (98.85 → "98.9", а не "98.8" через похибку float). */
export function formatAcc(x: number): string {
  return (Math.round(Number((x * 10).toPrecision(12))) / 10).toFixed(1);
}

/** Середня точність або null, якщо проаналізованих партій немає. */
export function avgAccuracy(t: Tally): number | null {
  return t.analyzedGames ? t.accSum / t.analyzedGames : null;
}

export function score(t: Tally): number {
  return t.games ? ((t.wins + 0.5 * t.draws) / t.games) * 100 : 0;
}

export function pct(n: number, total: number): number {
  return total ? (n / total) * 100 : 0;
}

/** Партія з погляду обраного гравця, уже після спільних фільтрів. */
export interface PlayerGame {
  url: string;
  endTime: number; // unix seconds
  ownRating: number;
  oppRating: number;
  oppUsername: string; // у нижньому регістрі
  outcome: Outcome;
  /** Точність гравця з Game Review або null, якщо партію не аналізували. */
  accuracy: number | null;
}

export function filterGames(games: Game[], username: string, f: Filters, now = Date.now()): PlayerGame[] {
  const me = username.toLowerCase();
  const start = periodStartMs(f.period, now);
  const cutoffSec = start === null ? -Infinity : start / 1000;
  const out: PlayerGame[] = [];

  for (const g of games) {
    if (g.end_time < cutoffSec) continue;
    if (g.rules !== "chess") continue;
    if (g.time_class !== f.timeClass) continue;
    if (f.ratedOnly && g.rated !== true) continue;

    const isWhite = g.white.username.toLowerCase() === me;
    const isBlack = g.black.username.toLowerCase() === me;
    if (!isWhite && !isBlack) continue;
    if (f.color === "white" && !isWhite) continue;
    if (f.color === "black" && !isBlack) continue;

    const mine = isWhite ? g.white : g.black;
    const opp = isWhite ? g.black : g.white;
    if (typeof opp.rating !== "number") continue;

    const acc = isWhite ? g.accuracies?.white : g.accuracies?.black;
    out.push({
      url: g.url,
      endTime: g.end_time,
      ownRating: mine.rating,
      oppRating: opp.rating,
      oppUsername: opp.username.toLowerCase(),
      outcome: toOutcome(mine.result),
      accuracy: isValidAccuracy(acc) ? acc : null,
    });
  }
  return out;
}

export interface Summary extends Tally {
  avgOpponent: number | null;
  avgOwn: number | null;
  /** Партія з найвищою точністю (за рівності — вищий рейтинг суперника, потім новіша). */
  bestAccuracyGame: (PlayerGame & { accuracy: number }) | null;
}

export function summarize(games: PlayerGame[]): Summary {
  const t = emptyTally();
  let opp = 0;
  let own = 0;
  let best: (PlayerGame & { accuracy: number }) | null = null;
  for (const g of games) {
    addGame(t, g);
    opp += g.oppRating;
    own += g.ownRating;
    if (g.accuracy !== null) {
      const better =
        !best ||
        g.accuracy > best.accuracy ||
        (g.accuracy === best.accuracy &&
          (g.oppRating > best.oppRating || (g.oppRating === best.oppRating && g.endTime > best.endTime)));
      if (better) best = g as PlayerGame & { accuracy: number };
    }
  }
  return {
    ...t,
    avgOpponent: t.games ? Math.round(opp / t.games) : null,
    avgOwn: t.games ? Math.round(own / t.games) : null,
    bestAccuracyGame: best,
  };
}

/** Рядок таблиці: будь-яке групування (рейтинг, час доби). */
export interface Row extends Tally {
  id: string;
  label: string;
  sublabel?: string;
  icon?: string; // напр. прапор країни
  order: number; // природний порядок групи
}

export function ratingRows(games: PlayerGame[], step: Step): Row[] {
  const map = new Map<number, Row>();
  for (const g of games) {
    const from = Math.floor(g.oppRating / step) * step;
    let r = map.get(from);
    if (!r) {
      r = { id: String(from), label: `${from}–${from + step - 1}`, order: from, ...emptyTally() };
      map.set(from, r);
    }
    addGame(r, g);
  }
  return [...map.values()];
}

// ---------- час доби ----------

export const TIME_SLOTS = [
  { id: "morning", label: "Ранок", range: "06:00–11:59", from: 6 },
  { id: "day", label: "День", range: "12:00–17:59", from: 12 },
  { id: "evening", label: "Вечір", range: "18:00–23:59", from: 18 },
  { id: "night", label: "Ніч", range: "00:00–05:59", from: 0 },
] as const;

function slotIndex(hour: number) {
  if (hour >= 6 && hour < 12) return 0;
  if (hour >= 12 && hour < 18) return 1;
  if (hour >= 18) return 2;
  return 3;
}

export interface TimeOfDay {
  slots: Row[];
  hours: Tally[]; // 24 елементи, індекс = година
  total: number;
}

/** Групує за локальним часом браузера (Date використовує таймзону користувача). */
export function timeOfDay(games: PlayerGame[], dayFilter: DayFilter): TimeOfDay {
  const slots: Row[] = TIME_SLOTS.map((s, i) => ({
    id: s.id,
    label: s.label,
    sublabel: s.range,
    order: i,
    ...emptyTally(),
  }));
  const hours = Array.from({ length: 24 }, emptyTally);
  let total = 0;

  for (const g of games) {
    const d = new Date(g.endTime * 1000);
    const wd = d.getDay(); // 0 = Нд, 6 = Сб
    const weekend = wd === 0 || wd === 6;
    if (dayFilter === "weekdays" && weekend) continue;
    if (dayFilter === "weekends" && !weekend) continue;
    const h = d.getHours();
    addGame(slots[slotIndex(h)], g);
    addGame(hours[h], g);
    total++;
  }
  return { slots, hours, total };
}

export function browserTimeZone(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "локальний час";
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "−";
  const abs = Math.abs(offsetMin);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return `${tz} (UTC${sign}${hh}${mm ? ":" + String(mm).padStart(2, "0") : ""})`;
}

// ---------- дні тижня ----------

export const WEEKDAYS = [
  { id: "mon", label: "Понеділок", short: "Пн" },
  { id: "tue", label: "Вівторок", short: "Вт" },
  { id: "wed", label: "Середа", short: "Ср" },
  { id: "thu", label: "Четвер", short: "Чт" },
  { id: "fri", label: "Пʼятниця", short: "Пт" },
  { id: "sat", label: "Субота", short: "Сб" },
  { id: "sun", label: "Неділя", short: "Нд" },
] as const;

export interface DayOfWeek {
  days: Row[]; // 7 рядків, Пн–Нд
  weekdays: Tally; // Пн–Пт
  weekends: Tally; // Сб–Нд
  grid: Tally[][]; // [день 0–6][слот 0–3 у порядку TIME_SLOTS]
  total: number;
}

/** Групує за днем тижня в локальному часі браузера; тиждень починається з понеділка. */
export function dayOfWeek(games: PlayerGame[]): DayOfWeek {
  const days: Row[] = WEEKDAYS.map((d, i) => ({ id: d.id, label: d.label, order: i, ...emptyTally() }));
  const weekdays = emptyTally();
  const weekends = emptyTally();
  const grid = WEEKDAYS.map(() => TIME_SLOTS.map(emptyTally));

  for (const g of games) {
    const d = new Date(g.endTime * 1000);
    const di = (d.getDay() + 6) % 7; // 0 = Пн … 6 = Нд
    addGame(days[di], g);
    addGame(di >= 5 ? weekends : weekdays, g);
    addGame(grid[di][slotIndex(d.getHours())], g);
  }
  return { days, weekdays, weekends, grid, total: games.length };
}
