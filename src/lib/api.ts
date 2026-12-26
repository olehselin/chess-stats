// Робота з публічним API Chess.com: список архівів, місячні архіви,
// кеш у пам'яті на час сесії, пачки запитів і повтори при 429/5xx.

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
  constructor(username: string) {
    super(`Гравця «${username}» не знайдено на Chess.com`);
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

export const BASE = "https://api.chess.com/pub/player";
const CONCURRENCY = 3;
const PAUSE_MS = 150;
const MAX_RETRIES = 3;
const ARCHIVE_LIST_TTL = 10 * 60 * 1000;
const CURRENT_MONTH_TTL = 5 * 60 * 1000;

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function isAbort(e: unknown) {
  return e instanceof DOMException && e.name === "AbortError";
}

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
    if (e instanceof ApiError && e.status === 404) throw new PlayerNotFoundError(username);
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

export interface Progress {
  loaded: number;
  total: number;
}

/**
 * Завантажує потрібні місяці пачками (CONCURRENCY одночасно, з паузою),
 * найновіші першими. Уже закешовані місяці не запитуються повторно.
 */
export async function loadGames(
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
  onProgress({ loaded: results.size, total });

  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const url = queue.shift()!;
      results.set(url, await fetchMonth(url, signal));
      onProgress({ loaded: results.size, total });
      if (queue.length) await sleep(PAUSE_MS);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));

  return assemble(key, all, needed, results);
}

export interface LoadResult {
  games: Game[];
  archivesTotal: number;
  updatedAt: number;
}

function assemble(key: string, all: string[], needed: string[], results: Map<string, Game[]>): LoadResult {
  const games: Game[] = [];
  for (const url of needed) games.push(...(results.get(url) ?? []));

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
export function loadGamesFromCache(username: string, period: Period): LoadResult | null {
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

