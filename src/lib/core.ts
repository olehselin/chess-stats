// Спільне для всіх платформ: уніфікована модель партії, періоди, помилки, прогрес.

export type Platform = "chesscom" | "lichess";

export const PLATFORM_NAME: Record<Platform, string> = {
  chesscom: "Chess.com",
  lichess: "Lichess",
};

export type TimeClass = "rapid" | "blitz" | "bullet" | "daily" | "classical" | "correspondence";
export type Outcome = "win" | "draw" | "loss";

/** Як закінчилась партія (однаково для обох платформ). */
export type Termination =
  | "checkmate"
  | "resignation"
  | "timeout"
  | "abandoned"
  | "stalemate"
  | "repetition"
  | "insufficient"
  | "agreed"
  | "fifty_move"
  | "time_vs_insufficient"
  | "draw_other"
  | "other";

const DRAW_TERMINATIONS = new Set<Termination>([
  "stalemate",
  "repetition",
  "insufficient",
  "agreed",
  "fifty_move",
  "time_vs_insufficient",
  "draw_other",
]);

export function isDrawTermination(t: Termination) {
  return DRAW_TERMINATIONS.has(t);
}

/** Узгоджує причину з результатом: нічия завжди має «нічийну» причину, перемога/поразка — ні. */
export function fitTermination(t: Termination, result: Outcome): Termination {
  if (result === "draw") return isDrawTermination(t) ? t : "draw_other";
  return isDrawTermination(t) ? "other" : t;
}

/** Партія з погляду обраного гравця — однакова для Chess.com і Lichess. */
export interface NormalizedGame {
  id: string;
  url: string;
  endTimeMs: number;
  timeClass: TimeClass;
  rated: boolean;
  userColor: "white" | "black";
  userRating: number;
  /** У нижньому регістрі — ключ для кешу країн. */
  opponentUsername: string;
  opponentRating: number;
  result: Outcome;
  termination: Termination;
  /** Точність гравця з аналізу партії; немає, якщо партію не аналізували. */
  userAccuracy?: number;
}

/** Ігри з ходами впродовж днів: час завершення не показує, коли насправді грали. */
export function isCorrespondence(tc: TimeClass) {
  return tc === "daily" || tc === "correspondence";
}

export function isValidAccuracy(acc: unknown): acc is number {
  return typeof acc === "number" && !Number.isNaN(acc) && acc > 0;
}

export type Period = "7d" | "30d" | "90d" | "1y" | "all";

export const PERIOD_DAYS: Record<Period, number | null> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "1y": 365,
  all: null,
};

/**
 * Початок періоду в мс, як на Chess.com: від півночі дати «сьогодні мінус N днів»
 * за локальним часом браузера. Напр. 25.12 + «7 днів» → з 18.12 00:00 (разом із сьогоднішнім днем).
 * Партії випадають з вибірки раз на добу опівночі, а не посеред дня рівно через N×24 години.
 * null — без обмеження («Весь час»).
 */
export function periodStartMs(period: Period, now = Date.now()): number | null {
  const days = PERIOD_DAYS[period];
  if (days === null) return null;
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - days).getTime();
}

export class PlayerNotFoundError extends Error {
  constructor(username: string, platform: Platform) {
    super(`Гравця «${username}» не знайдено на ${PLATFORM_NAME[platform]}`);
    this.name = "PlayerNotFoundError";
  }
}

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function isAbort(e: unknown) {
  return e instanceof DOMException && e.name === "AbortError";
}

/** months — місячні архіви Chess.com (є total); games — стрім партій Lichess (лише лічильник). */
export interface Progress {
  loaded: number;
  total: number;
  unit?: "months" | "games";
}

export interface LoadResult {
  games: NormalizedGame[];
  archivesTotal: number;
  updatedAt: number;
  /** Користувач зупинив завантаження — показуємо статистику за вже отриманими партіями. */
  partial?: boolean;
}
