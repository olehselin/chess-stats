import { perfSample, performanceFromSamples, type Performance, type PerfSample } from "./performance";
import { isValidAccuracy, PERIOD_DAYS, periodStartMs, type NormalizedGame, type Period, type TimeClass } from "./core";

export { isValidAccuracy };
export type { Outcome, TimeClass } from "./core";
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

export interface Tally {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  /** Скільки партій мають Game Review (валідну точність). */
  analyzedGames: number;
  /** Сума точності по проаналізованих партіях. */
  accSum: number;
  /** Партії з валідними рейтингами — для Performance Rating. */
  perf: PerfSample[];
}

export const emptyTally = (): Tally => ({
  games: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  analyzedGames: 0,
  accSum: 0,
  perf: [],
});

/** Performance Rating групи (null, якщо немає партій з рейтингами). */
export function perfOf(t: Tally): Performance | null {
  return performanceFromSamples(t.perf);
}

/** Мінімум проаналізованих партій, щоб середня точність не вважалась малою вибіркою. */
export const MIN_ACC_SAMPLE = 3;

export function addGame(t: Tally, g: Pick<PlayerGame, "result" | "userAccuracy" | "opponentRating" | "userRating">) {
  t.games++;
  const ps = perfSample(g);
  if (ps) t.perf.push(ps);
  if (g.result === "win") t.wins++;
  else if (g.result === "draw") t.draws++;
  else t.losses++;
  // Партії без аналізу в середнє не входять (і не рахуються як 0%).
  if (g.userAccuracy !== undefined) {
    t.analyzedGames++;
    t.accSum += g.userAccuracy;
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

/** Партія з погляду обраного гравця, уже після спільних фільтрів (однакова для всіх платформ). */
export type PlayerGame = NormalizedGame;
type AnalyzedGame = PlayerGame & { userAccuracy: number };

export function filterGames(games: NormalizedGame[], f: Filters, now = Date.now()): PlayerGame[] {
  const start = periodStartMs(f.period, now) ?? -Infinity;
  return games.filter(
    (g) =>
      g.endTimeMs >= start &&
      g.timeClass === f.timeClass &&
      (!f.ratedOnly || g.rated) &&
      (f.color === "all" || g.userColor === f.color),
  );
}

export interface Summary extends Tally {
  avgOpponent: number | null;
  avgOwn: number | null;
  /** Партія з найвищою точністю (за рівності — вищий рейтинг суперника, потім новіша). */
  bestAccuracyGame: AnalyzedGame | null;
}

export function summarize(games: PlayerGame[]): Summary {
  const t = emptyTally();
  let opp = 0;
  let own = 0;
  let best: AnalyzedGame | null = null;
  for (const g of games) {
    addGame(t, g);
    opp += g.opponentRating;
    own += g.userRating;
    if (g.userAccuracy !== undefined) {
      const better =
        !best ||
        g.userAccuracy > best.userAccuracy ||
        (g.userAccuracy === best.userAccuracy &&
          (g.opponentRating > best.opponentRating ||
            (g.opponentRating === best.opponentRating && g.endTimeMs > best.endTimeMs)));
      if (better) best = g as AnalyzedGame;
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
    const from = Math.floor(g.opponentRating / step) * step;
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
    const d = new Date(g.endTimeMs);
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
    const d = new Date(g.endTimeMs);
    const di = (d.getDay() + 6) % 7; // 0 = Пн … 6 = Нд
    addGame(days[di], g);
    addGame(di >= 5 ? weekends : weekdays, g);
    addGame(grid[di][slotIndex(d.getHours())], g);
  }
  return { days, weekdays, weekends, grid, total: games.length };
}

// ---------- ігор на день ----------

/** Локальна календарна дата браузера у форматі YYYY-MM-DD. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function startOfLocalDay(ms: number) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export interface GamesPerDay {
  games: number;
  /** Днів у періоді: 7/30/90/365, для «Весь час» — від дня найдавнішої гри до сьогодні. */
  totalDays: number;
  activeDays: number;
  perDay: number;
  /** Середнє лише в дні, коли гравець грав. */
  perActiveDay: number;
}

export function gamesPerDay(games: PlayerGame[], period: Period, now = Date.now()): GamesPerDay {
  const active = new Set(games.map((g) => localDayKey(g.endTimeMs)));
  let total = PERIOD_DAYS[period];
  if (total === null) {
    const oldest = games.reduce((m, g) => Math.min(m, g.endTimeMs), Infinity);
    // Календарні дні включно з сьогоднішнім; Math.round згладжує переходи на літній/зимовий час.
    total = Number.isFinite(oldest)
      ? Math.round((startOfLocalDay(now) - startOfLocalDay(oldest)) / 86_400_000) + 1
      : 1;
  }
  // Період рахується від півночі «сьогодні мінус N», тож активних дат може бути N+1 — не показуємо «8 з 7».
  const totalDays = Math.max(1, total, active.size);
  return {
    games: games.length,
    totalDays,
    activeDays: active.size,
    perDay: games.length / totalDays,
    perActiveDay: active.size ? games.length / active.size : 0,
  };
}

/** 1 день, 2 дні, 5 днів */
export function daysWord(n: number) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "день";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "дні";
  return "днів";
}

/** 1 гра, 2 гри, 5 ігор */
export function gamesWord(n: number) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "гра";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "гри";
  return "ігор";
}

/** Головна цифра картки «Ігор на день»: "0", якщо ігор немає. */
export function perDayValue(p: GamesPerDay): string {
  return p.activeDays === 0 ? "0" : formatAcc(p.perDay);
}

/** Підпис під головною цифрою — без повтору середнього, якщо гравець грав щодня. */
export function perDayCaption(p: GamesPerDay): string {
  if (p.activeDays === 0) return "Немає ігор за цей період";
  if (p.activeDays >= p.totalDays) return `Без пропусків · ${p.activeDays} з ${p.totalDays} ${daysWord(p.totalDays)}`;
  return `Грав ${p.activeDays} з ${p.totalDays} дн. · по ${formatAcc(p.perActiveDay)} в ігровий день`;
}

export function perDayTooltip(p: GamesPerDay): string {
  return (
    `Головна цифра — середнє за всі дні періоду (${p.games} ${gamesWord(p.games)} / ${p.totalDays} дн.). ` +
    "Якщо були вихідні без шахів, знизу показано середнє лише за ті дні, коли ти грав."
  );
}

export const DAY_INDEX_BUCKETS = [
  { id: "1-2", label: "1–2 гра дня", sublabel: "розігрів", from: 1, to: 2 },
  { id: "3-5", label: "3–5 гра дня", from: 3, to: 5 },
  { id: "6-10", label: "6–10 гра дня", from: 6, to: 10 },
  { id: "11+", label: "11+ гра дня", sublabel: "марафон", from: 11, to: Infinity },
] as const;

export interface DayRecord extends Tally {
  day: string; // YYYY-MM-DD
  dateMs: number;
}

export interface DailyLoad {
  /** Корзини за порядковим номером партії в межах дня. */
  buckets: Row[];
  record: DayRecord | null;
  total: number;
}

/**
 * Групує партії за локальною датою, у кожному дні сортує за endTimeMs і дає номер 1, 2, 3…
 * Потім рахує результативність за корзинами номерів і день-рекорд.
 */
export function dailyLoad(games: PlayerGame[]): DailyLoad {
  const byDay = new Map<string, PlayerGame[]>();
  for (const g of games) {
    const k = localDayKey(g.endTimeMs);
    const list = byDay.get(k);
    if (list) list.push(g);
    else byDay.set(k, [g]);
  }

  const buckets: Row[] = DAY_INDEX_BUCKETS.map((b, i) => ({
    id: b.id,
    label: b.label,
    ...("sublabel" in b ? { sublabel: b.sublabel } : {}),
    order: i,
    ...emptyTally(),
  }));

  let record: DayRecord | null = null;
  for (const [day, list] of byDay) {
    list.sort((a, b) => a.endTimeMs - b.endTimeMs);
    const t = emptyTally();
    list.forEach((g, i) => {
      const n = i + 1;
      addGame(buckets[DAY_INDEX_BUCKETS.findIndex((b) => n >= b.from && n <= b.to)], g);
      addGame(t, g);
    });
    // Рівна кількість — беремо свіжіший день.
    if (!record || t.games > record.games || (t.games === record.games && day > record.day)) {
      record = { day, dateMs: list[0].endTimeMs, ...t };
    }
  }
  return { buckets, record, total: games.length };
}
