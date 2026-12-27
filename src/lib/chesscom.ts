// Адаптер Chess.com: список архівів, місячні архіви, кеш у пам'яті на час сесії,
// пачки запитів і повтори при 429/5xx. Назовні віддає NormalizedGame[].

import {
  ApiError,
  isAbort,
  isValidAccuracy,
  periodStartMs,
  PlayerNotFoundError,
  sleep,
  type LoadResult,
  type NormalizedGame,
  type Outcome,
  type Period,
  type Progress,
  type Termination,
  type TimeClass,
} from "./core";

export interface Side {
  username: string;
  rating: number;
  result: string;
}

export interface Game {
  url: string;
  end_time: number; // unix seconds
  time_class: string;
  rules: string;
  rated: boolean;
  white: Side;
  black: Side;
  /** Точність із Game Review; є лише в проаналізованих партіях. */
  accuracies?: { white?: number; black?: number };
}

export const BASE = "https://api.chess.com/pub/player";
const CONCURRENCY = 3;
const PAUSE_MS = 150;
const MAX_RETRIES = 3;
const ARCHIVE_LIST_TTL = 10 * 60 * 1000;
const CURRENT_MONTH_TTL = 5 * 60 * 1000;

export async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { signal });
    } catch (e) {
      if (isAbort(e)) throw e;
      if (attempt < MAX_RETRIES) {
        await sleep(800 * 2 ** attempt);
        continue;
      }
      throw new ApiError("Не вдалося з'єднатися з Chess.com. Перевірте інтернет і спробуйте ще раз.");
    }
    if (res.ok) return (await res.json()) as T;
    if (res.status === 404) throw new ApiError("not found", 404);
    if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
      const retryAfter = Number(res.headers.get("Retry-After"));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
      continue;
    }
    throw new ApiError(
      res.status === 429
        ? "Chess.com тимчасово обмежив кількість запитів. Зачекайте хвилину й спробуйте ще раз."
        : `Тимчасова помилка API Chess.com (код ${res.status}). Спробуйте пізніше.`,
      res.status,
    );
  }
}

// ---------- кеш на час сесії ----------

const archiveListCache = new Map<string, { urls: string[]; at: number }>();
const monthCache = new Map<string, { games: Game[]; at: number }>();
const inflight = new Map<string, Promise<Game[]>>();

function parseArchiveMonth(url: string): { y: number; m: number } | null {
  const match = url.match(/\/games\/(\d{4})\/(\d{2})\/?$/);
  return match ? { y: Number(match[1]), m: Number(match[2]) } : null;
}

function isCurrentMonth(url: string) {
  const p = parseArchiveMonth(url);
  const now = new Date();
  return !!p && p.y === now.getUTCFullYear() && p.m === now.getUTCMonth() + 1;
}

export async function getArchiveList(username: string, signal?: AbortSignal): Promise<string[]> {
  const key = username.toLowerCase();
  const cached = archiveListCache.get(key);
  if (cached && Date.now() - cached.at < ARCHIVE_LIST_TTL) return cached.urls;
  try {
    const data = await fetchJson<{ archives: string[] }>(
      `${BASE}/${encodeURIComponent(key)}/games/archives`,
      signal,
    );
    const urls = data.archives ?? [];
    archiveListCache.set(key, { urls, at: Date.now() });
    return urls;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) throw new PlayerNotFoundError(username, "chesscom");
    throw e;
  }
}

function slimGame(g: Game): Game {
  return {
    url: g.url,
    end_time: g.end_time,
    time_class: g.time_class,
    rules: g.rules,
    rated: g.rated,
    white: { username: g.white.username, rating: g.white.rating, result: g.white.result },
    black: { username: g.black.username, rating: g.black.rating, result: g.black.result },
    ...(g.accuracies ? { accuracies: { white: g.accuracies.white, black: g.accuracies.black } } : {}),
  };
}

function getCachedMonth(url: string): Game[] | null {
  const c = monthCache.get(url);
  if (!c) return null;
  if (isCurrentMonth(url) && Date.now() - c.at > CURRENT_MONTH_TTL) return null;
  return c.games;
}

function fetchMonth(url: string, signal?: AbortSignal): Promise<Game[]> {
  const existing = inflight.get(url);
  if (existing) return existing;
  const p = fetchJson<{ games: Game[] }>(url, signal)
    .then((data) => {
      const games = (data.games ?? []).map(slimGame);
      monthCache.set(url, { games, at: Date.now() });
      return games;
    })
    .catch((e) => {
      // 404 для окремого місяця трактуємо як порожній архів
      if (e instanceof ApiError && e.status === 404) return [];
      throw e;
    })
    .finally(() => inflight.delete(url));
  inflight.set(url, p);
  return p;
}

/** Вибирає лише ті місячні архіви, які можуть містити ігри за період. */
export function selectArchives(urls: string[], period: Period, now = Date.now()): string[] {
  const cutoff = periodStartMs(period, now);
  if (cutoff === null) return urls;
  return urls.filter((u) => {
    const p = parseArchiveMonth(u);
    if (!p) return true;
    const monthEnd = Date.UTC(p.y, p.m, 1); // p.m 1-based → початок наступного місяця
    return monthEnd > cutoff;
  });
}

/**
 * Завантажує потрібні місяці пачками (CONCURRENCY одночасно, з паузою),
 * найновіші першими. Уже закешовані місяці не запитуються повторно.
 */
export async function loadChessCom(
  username: string,
  period: Period,
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
  force = false,
): Promise<LoadResult> {
  const key = username.toLowerCase();
  if (force) {
    // Примусове оновлення: перезапитуємо список архівів і поточний місяць (минулі місяці вже не змінюються).
    archiveListCache.delete(key);
    for (const url of monthCache.keys()) if (isCurrentMonth(url) && url.toLowerCase().includes(`/player/${key}/`)) monthCache.delete(url);
  }
  const all = await getArchiveList(username, signal);
  const needed = selectArchives(all, period).slice().reverse(); // новіші першими
  const total = needed.length;
  const results = new Map<string, Game[]>();
  const queue: string[] = [];

  for (const url of needed) {
    const cached = getCachedMonth(url);
    if (cached) results.set(url, cached);
    else queue.push(url);
  }
  onProgress({ loaded: results.size, total, unit: "months" });

  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const url = queue.shift()!;
      results.set(url, await fetchMonth(url, signal));
      onProgress({ loaded: results.size, total, unit: "months" });
      if (queue.length) await sleep(PAUSE_MS);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));

  return assemble(key, all, needed, results);
}

const DRAW_RESULTS = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);

function toOutcome(result: string): Outcome {
  if (result === "win") return "win";
  if (DRAW_RESULTS.has(result)) return "draw";
  return "loss";
}

const DECISIVE: Record<string, Termination> = {
  checkmated: "checkmate",
  resigned: "resignation",
  timeout: "timeout",
  abandoned: "abandoned",
};

const DRAWN: Record<string, Termination> = {
  stalemate: "stalemate",
  repetition: "repetition",
  insufficient: "insufficient",
  agreed: "agreed",
  "50move": "fifty_move",
  timevsinsufficient: "time_vs_insufficient",
};

/**
 * У переможця в result просто "win", тож причину перемоги беремо з result суперника,
 * причину поразки — з result самого гравця, нічиєї — з будь-кого з них.
 */
function chessComTermination(outcome: Outcome, mine: string, opp: string): Termination {
  if (outcome === "win") return DECISIVE[opp] ?? "other";
  if (outcome === "loss") return DECISIVE[mine] ?? "other";
  return DRAWN[mine] ?? DRAWN[opp] ?? "draw_other";
}

const TIME_CLASSES = new Set<string>(["rapid", "blitz", "bullet", "daily"]);

/** Chess.com → NormalizedGame; null для варіантів, чужих партій і партій без рейтингу суперника. */
export function normalizeChessCom(g: Game, me: string): NormalizedGame | null {
  if (g.rules !== "chess" || !TIME_CLASSES.has(g.time_class)) return null;
  const isWhite = g.white.username.toLowerCase() === me;
  const isBlack = g.black.username.toLowerCase() === me;
  if (!isWhite && !isBlack) return null;
  const mine = isWhite ? g.white : g.black;
  const opp = isWhite ? g.black : g.white;
  if (typeof opp.rating !== "number") return null;
  const acc = isWhite ? g.accuracies?.white : g.accuracies?.black;
  const result = toOutcome(mine.result);
  return {
    id: g.url,
    url: g.url,
    endTimeMs: g.end_time * 1000,
    timeClass: g.time_class as TimeClass,
    rated: g.rated === true,
    userColor: isWhite ? "white" : "black",
    userRating: mine.rating,
    opponentUsername: opp.username.toLowerCase(),
    opponentRating: opp.rating,
    result,
    termination: chessComTermination(result, mine.result, opp.result),
    ...(isValidAccuracy(acc) ? { userAccuracy: acc } : {}),
  };
}

function assemble(key: string, all: string[], needed: string[], results: Map<string, Game[]>): LoadResult {
  const games: NormalizedGame[] = [];
  for (const url of needed)
    for (const g of results.get(url) ?? []) {
      const n = normalizeChessCom(g, key);
      if (n) games.push(n);
    }

  // Актуальність даних: коли востаннє отримано список архівів і поточний місяць.
  let updatedAt = archiveListCache.get(key)?.at ?? Date.now();
  const newest = needed[0];
  if (newest && isCurrentMonth(newest)) updatedAt = Math.min(updatedAt, monthCache.get(newest)?.at ?? Date.now());
  return { games, archivesTotal: all.length, updatedAt };
}

/**
 * Синхронна спроба зібрати ігри лише з кешу (без мережі). Повертає null, якщо
 * хоч чогось бракує — тоді потрібне справжнє завантаження.
 */
export function loadChessComFromCache(username: string, period: Period): LoadResult | null {
  const key = username.toLowerCase();
  const list = archiveListCache.get(key);
  if (!list || Date.now() - list.at >= ARCHIVE_LIST_TTL) return null;
  const needed = selectArchives(list.urls, period).slice().reverse();
  const results = new Map<string, Game[]>();
  for (const url of needed) {
    const cached = getCachedMonth(url);
    if (!cached) return null;
    results.set(url, cached);
  }
  return assemble(key, list.urls, needed, results);
}

