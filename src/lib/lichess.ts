// Адаптер Lichess: стрім партій у NDJSON, мапінг у NormalizedGame, кеш у пам'яті.

import {
  ApiError,
  fitTermination,
  isAbort,
  sleep,
  isValidAccuracy,
  periodStartMs,
  PlayerNotFoundError,
  type LoadResult,
  type NormalizedGame,
  type Period,
  type Outcome,
  type Progress,
  type Termination,
  type TimeClass,
} from "./core";

export const LICHESS = "https://lichess.org";

const CACHE_TTL = 10 * 60 * 1000;
/** Партії, створені трохи раніше старту періоду, можуть завершитися вже в ньому. */
const SINCE_MARGIN = 24 * 60 * 60 * 1000;

interface LichessPlayer {
  user?: { id: string; name: string };
  rating?: number;
  aiLevel?: number;
  analysis?: { accuracy?: number };
}

export interface LichessGame {
  id: string;
  rated: boolean;
  variant: string;
  speed: string;
  status: string;
  createdAt: number;
  lastMoveAt?: number;
  winner?: "white" | "black";
  players: { white: LichessPlayer; black: LichessPlayer };
}

const SPEEDS: Record<string, TimeClass> = {
  ultraBullet: "bullet",
  bullet: "bullet",
  blitz: "blitz",
  rapid: "rapid",
  classical: "classical",
  correspondence: "correspondence",
};

/** Причина з game.status. "timeout" на Lichess — вихід/дисконект, а не прапорець. */
function lichessTermination(g: LichessGame): Termination {
  switch (g.status) {
    case "mate":
      return "checkmate";
    case "resign":
      return "resignation";
    case "outoftime":
      return g.winner ? "timeout" : "time_vs_insufficient";
    case "timeout":
      return "abandoned";
    case "stalemate":
      return "stalemate";
    case "draw":
      return "draw_other";
    default:
      return "other";
  }
}

/** Lichess → NormalizedGame; null для варіантів, скасованих партій, ігор проти AI і чужих партій. */
export function normalizeLichess(g: LichessGame, me: string): NormalizedGame | null {
  if (g.variant !== "standard") return null;
  if (g.status === "aborted" || g.status === "noStart") return null;
  const { white, black } = g.players;
  if (!white?.user || !black?.user || white.aiLevel !== undefined || black.aiLevel !== undefined) return null;
  const timeClass = SPEEDS[g.speed];
  if (!timeClass) return null;

  const userColor = white.user.id === me ? "white" : black.user.id === me ? "black" : null;
  if (!userColor) return null;
  const mine = userColor === "white" ? white : black;
  const opp = userColor === "white" ? black : white;
  if (typeof mine.rating !== "number" || typeof opp.rating !== "number") return null;

  const acc = mine.analysis?.accuracy;
  const result: Outcome = !g.winner ? "draw" : g.winner === userColor ? "win" : "loss";
  return {
    id: g.id,
    url: `${LICHESS}/${g.id}`,
    endTimeMs: g.lastMoveAt ?? g.createdAt, // уже в мілісекундах
    timeClass,
    rated: g.rated === true,
    userColor,
    userRating: mine.rating,
    opponentUsername: opp.user!.id,
    opponentRating: opp.rating,
    result,
    termination: fitTermination(lichessTermination(g), result),
    ...(isValidAccuracy(acc) ? { userAccuracy: acc } : {}),
  };
}

// ---------- кеш ----------

interface Entry {
  /** Від якого моменту партії гарантовано є в кеші (null — уся історія). */
  coversFrom: number | null;
  games: NormalizedGame[];
  at: number;
}

/** Ключ `${platform}:${username}:${period}`; для пошуку беремо будь-який ширший період. */
const cache = new Map<string, Entry>();
const cacheKey = (user: string, period: Period) => `lichess:${user}:${period}`;

function findCached(user: string, period: Period): Entry | null {
  const need = periodStartMs(period);
  let best: Entry | null = null;
  for (const [k, e] of cache) {
    if (!k.startsWith(`lichess:${user}:`) || Date.now() - e.at >= CACHE_TTL) continue;
    const covers = e.coversFrom === null || (need !== null && e.coversFrom <= need);
    if (covers && (!best || e.at > best.at)) best = e;
  }
  return best;
}

function slice(e: Entry, period: Period): LoadResult {
  const start = periodStartMs(period) ?? -Infinity;
  return { games: e.games.filter((g) => g.endTimeMs >= start), archivesTotal: e.games.length, updatedAt: e.at };
}

export function loadLichessFromCache(username: string, period: Period): LoadResult | null {
  const e = findCached(username.toLowerCase(), period);
  return e ? slice(e, period) : null;
}

// ---------- черга запитів ----------

/**
 * Lichess просить робити лише один запит одночасно (інакше 429). Тому стріми й batch-запити
 * йдуть строго по черзі: наступний стартує, коли попередній повністю завершився чи скасувався.
 */
let tail: Promise<unknown> = Promise.resolve();
const GAP_MS = 250;

function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(() => sleep(GAP_MS)).then(task);
  tail = run.catch(() => {});
  return run;
}

const RATE_LIMITED = "Lichess тимчасово обмежив кількість запитів. Зачекайте кілька секунд і спробуйте ще раз.";
const RETRY_429_MS = 3000;

/** fetch із одним повтором після паузи на 429 (вже всередині черги). */
async function fetchLichess(url: string, init: RequestInit, signal: AbortSignal): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { ...init, signal });
    if (res.status !== 429 || attempt >= 1) return res;
    await res.body?.cancel().catch(() => {});
    await sleep(RETRY_429_MS);
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  }
}

// ---------- NDJSON-стрім ----------

/** Читає NDJSON частинами: неповний останній рядок чанка лишається в буфері до наступного. */
async function readNdjson<T>(body: ReadableStream<Uint8Array>, onItem: (item: T) => void, signal: AbortSignal) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  const onAbort = () => reader.cancel().catch(() => {});
  signal.addEventListener("abort", onAbort);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (signal.aborted) return;
      buf += decoder.decode(value, { stream: !done });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line) onItem(JSON.parse(line) as T);
      }
      if (done) break;
    }
    const rest = buf.trim();
    if (rest) onItem(JSON.parse(rest) as T);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

/**
 * Завантажує партії за період одним стрімом (новіші першими).
 * signal — скасування (зміна гравця/періоду): кидає AbortError.
 * stop — «Зупинити» від користувача: повертає вже отримані партії з partial: true.
 */
export function loadLichess(
  username: string,
  period: Period,
  onProgress: (p: Progress) => void,
  signal: AbortSignal,
  stop: AbortSignal,
  force = false,
): Promise<LoadResult> {
  if (!force) {
    const hit = findCached(username.toLowerCase(), period);
    if (hit) return Promise.resolve(slice(hit, period));
  }
  return exclusive(() => {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    return streamLichess(username, period, onProgress, signal, stop);
  });
}

async function streamLichess(
  username: string,
  period: Period,
  onProgress: (p: Progress) => void,
  signal: AbortSignal,
  stop: AbortSignal,
): Promise<LoadResult> {
  const me = username.toLowerCase();
  const start = periodStartMs(period);
  const params = new URLSearchParams({ accuracy: "true", moves: "false", tags: "false", opening: "false" });
  if (start !== null) params.set("since", String(start - SINCE_MARGIN));

  const ctrl = new AbortController();
  const abort = () => ctrl.abort();
  signal.addEventListener("abort", abort);
  stop.addEventListener("abort", abort);

  const games: NormalizedGame[] = [];
  let seen = 0;
  let oldestCreated = Infinity;
  const at = Date.now();
  try {
    let res: Response;
    try {
      res = await fetchLichess(
        `${LICHESS}/api/games/user/${encodeURIComponent(me)}?${params}`,
        { headers: { Accept: "application/x-ndjson" } },
        ctrl.signal,
      );
    } catch (e) {
      if (isAbort(e) && !signal.aborted) return { games, archivesTotal: 0, updatedAt: at, partial: true };
      if (isAbort(e)) throw e;
      throw new ApiError("Не вдалося з'єднатися з Lichess. Перевірте інтернет і спробуйте ще раз.");
    }
    if (res.status === 404) throw new PlayerNotFoundError(username, "lichess");
    if (res.status === 429) throw new ApiError(RATE_LIMITED, 429);
    if (!res.ok || !res.body) throw new ApiError(`Тимчасова помилка API Lichess (код ${res.status}). Спробуйте пізніше.`, res.status);

    onProgress({ loaded: 0, total: 0, unit: "games" });
    let lastReport = 0;
    try {
      await readNdjson<LichessGame>(
        res.body,
        (g) => {
          seen++;
          oldestCreated = Math.min(oldestCreated, g.createdAt);
          const n = normalizeLichess(g, me);
          if (n) games.push(n);
          const now = performance.now();
          if (now - lastReport > 120) {
            lastReport = now;
            onProgress({ loaded: seen, total: 0, unit: "games" });
          }
        },
        ctrl.signal,
      );
    } catch (e) {
      if (!ctrl.signal.aborted && !isAbort(e)) {
        throw new ApiError("З'єднання з Lichess перервалося під час завантаження. Спробуйте ще раз.");
      }
    }
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");

    const partial = stop.aborted;
    // Зупинений стрім (новіші першими) усе одно повністю покриває час від найстарішої отриманої партії.
    const coversFrom = partial
      ? Number.isFinite(oldestCreated)
        ? oldestCreated + SINCE_MARGIN
        : Date.now()
      : start;
    cache.set(cacheKey(me, period), { coversFrom, games, at });
    const begin = start ?? -Infinity;
    return {
      games: games.filter((g) => g.endTimeMs >= begin),
      archivesTotal: games.length,
      updatedAt: at,
      ...(partial ? { partial: true } : {}),
    };
  } finally {
    signal.removeEventListener("abort", abort);
    stop.removeEventListener("abort", abort);
  }
}

// ---------- профілі (країни) ----------

export interface LichessUser {
  id: string;
  profile?: { flag?: string; country?: string };
}

/** POST /api/users: до 300 нікнеймів через кому за один запит. */
export function fetchLichessUsers(ids: string[], signal: AbortSignal): Promise<LichessUser[]> {
  return exclusive(async () => {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    let res: Response;
    try {
      res = await fetchLichess(
        `${LICHESS}/api/users`,
        { method: "POST", headers: { "Content-Type": "text/plain" }, body: ids.join(",") },
        signal,
      );
    } catch (e) {
      if (isAbort(e)) throw e;
      throw new ApiError("Не вдалося з'єднатися з Lichess. Перевірте інтернет і спробуйте ще раз.");
    }
    if (res.status === 429) throw new ApiError(RATE_LIMITED, 429);
    if (!res.ok) throw new ApiError(`Тимчасова помилка API Lichess (код ${res.status}). Спробуйте пізніше.`, res.status);
    return (await res.json()) as LichessUser[];
  });
}
