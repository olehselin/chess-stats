// Країни суперників: Chess.com — профіль на кожного суперника через безпечну чергу,
// Lichess — batch-запит до 300 профілів. Кеш username → код країни в localStorage
// окремо для кожної платформи; назви через Intl.DisplayNames і emoji-прапори.

import { BASE, fetchJson } from "./chesscom";
import { ApiError, isAbort, sleep, type Platform } from "./core";
import { fetchLichessUsers } from "./lichess";
import { addGame, emptyTally, type PlayerGame, type Row } from "./stats";

/** Маркер «профіль недоступний / країна невідома». */
export const UNKNOWN = "?";

const STORAGE_KEYS: Record<Platform, string> = {
  chesscom: "primemove:opponent-countries:v1",
  lichess: "primemove:lichess:opponent-countries:v1",
};
const MAX_ENTRIES = 15_000; // ~300 КБ JSON: достатньо, і сховище не переповнюється
const CONCURRENCY = 3;
const PAUSE_MS = 175;
const SAVE_EVERY = 20;

/** Скільки суперників перевіряти за один клік: Chess.com — запит на кожного, Lichess — по 300 за запит. */
export const BATCH_LIMIT: Record<Platform, number> = { chesscom: 200, lichess: 3000 };
const LICHESS_CHUNK = 300;
const LICHESS_PAUSE_MS = 400;

// ---------- кеш ----------

class CountryStore {
  private map = new Map<string, string>(); // порядок вставки = від найстарішого до найновішого
  private loaded = false;
  constructor(private key: string) {}

  private ensureLoaded() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return;
      const entries: unknown = JSON.parse(raw);
      if (!Array.isArray(entries)) return;
      for (const e of entries) {
        if (Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string") this.map.set(e[0], e[1]);
      }
    } catch {
      // пошкоджений або недоступний localStorage: працюємо лише з пам'яттю
    }
  }

  get(username: string) {
    this.ensureLoaded();
    return this.map.get(username);
  }

  has(username: string) {
    return this.get(username) !== undefined;
  }

  remember(username: string, code: string) {
    this.ensureLoaded();
    this.map.delete(username);
    this.map.set(username, code);
    while (this.map.size > MAX_ENTRIES) this.map.delete(this.map.keys().next().value!);
  }

  persist() {
    let entries = [...this.map];
    for (;;) {
      try {
        localStorage.setItem(this.key, JSON.stringify(entries));
        return;
      } catch {
        // QuotaExceeded: відкидаємо найстаріші записи й пробуємо ще раз
        if (entries.length < 100) return;
        entries = entries.slice(Math.floor(entries.length / 2));
      }
    }
  }
}

const stores: Record<Platform, CountryStore> = {
  chesscom: new CountryStore(STORAGE_KEYS.chesscom),
  lichess: new CountryStore(STORAGE_KEYS.lichess),
};

export function getCountry(platform: Platform, username: string): string | undefined {
  return stores[platform].get(username);
}

// ---------- коди, назви, прапори ----------

/** "https://api.chess.com/pub/country/UA" → "UA" */
export function parseCountryCode(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const m = url.match(/\/country\/([A-Za-z]{2})\/?$/);
  return m ? m[1].toUpperCase() : null;
}

function regionalFlag(code: string) {
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** Прапори-теги для частин Великої Британії (напр. "gbeng"). */
function tagFlag(tag: string) {
  return String.fromCodePoint(0x1f3f4, ...[...tag].map((c) => 0xe0000 + c.charCodeAt(0)), 0xe007f);
}

/**
 * Прапор із профілю Lichess → код у форматі Chess.com.
 * Кастомні прапори («_earth», «_pirate», «_rainbow»…) і порожнє значення → UNKNOWN.
 */
const LICHESS_REGIONS: Record<string, string> = {
  "GB-ENG": "XE",
  "GB-SCT": "XS",
  "GB-WLS": "XW",
  "GB-NIR": "XN",
  "ES-CT": "XC",
  "ES-EU": "XB",
  "ES-GA": "XG",
  "ES-CN": "XA",
  IC: "XA",
};

export function parseLichessFlag(flag: unknown): string {
  if (typeof flag !== "string" || !flag || flag.startsWith("_")) return UNKNOWN;
  const code = flag.toUpperCase();
  const mapped = LICHESS_REGIONS[code] ?? code;
  return countryInfo(mapped).code === UNKNOWN ? UNKNOWN : mapped;
}

// Нестандартні коди Chess.com (і регіони Lichess, зведені до них)
const SPECIAL: Record<string, { name: string; flag: string }> = {
  XX: { name: "Міжнародний", flag: "🌍" },
  XE: { name: "Англія", flag: tagFlag("gbeng") },
  XS: { name: "Шотландія", flag: tagFlag("gbsct") },
  XW: { name: "Уельс", flag: tagFlag("gbwls") },
  XN: { name: "Північна Ірландія", flag: "🏳️" },
  EU: { name: "Європейський Союз", flag: regionalFlag("EU") },
  XK: { name: "Косово", flag: regionalFlag("XK") },
  XA: { name: "Канарські острови", flag: regionalFlag("IC") },
  XB: { name: "Країна Басків", flag: "🏳️" },
  XC: { name: "Каталонія", flag: "🏳️" },
  XG: { name: "Галісія", flag: "🏳️" },
};

const UNKNOWN_INFO = { code: UNKNOWN, name: "Невідомо", flag: "❔" };

/** На Lichess прапор у профілі необов'язковий, і там є кастомні прапори — тож це не «невідомо», а «не вказано». */
export function unknownInfo(platform: Platform): CountryInfo {
  return platform === "lichess" ? { ...UNKNOWN_INFO, name: "Не вказано / Інше" } : UNKNOWN_INFO;
}

let displayNames: Intl.DisplayNames | null | undefined;
function regionName(code: string): string | undefined {
  if (displayNames === undefined) {
    try {
      displayNames = new Intl.DisplayNames(["uk"], { type: "region", fallback: "none" });
    } catch {
      displayNames = null;
    }
  }
  try {
    const n = displayNames?.of(code);
    return n && n !== code ? n : undefined;
  } catch {
    return undefined;
  }
}

export interface CountryInfo {
  code: string;
  name: string;
  flag: string;
}

const infoCache = new Map<string, CountryInfo>();

export function countryInfo(code: string): CountryInfo {
  const hit = infoCache.get(code);
  if (hit) return hit;
  let info: CountryInfo = UNKNOWN_INFO;
  const special = SPECIAL[code];
  if (special) info = { code, ...special };
  else if (/^[A-Z]{2}$/.test(code)) {
    const name = regionName(code);
    if (name) info = { code, name, flag: regionalFlag(code) };
  }
  infoCache.set(code, info);
  return info;
}

// ---------- завантаження профілів ----------

/**
 * Chess.com: профілі по одному (CONCURRENCY одночасно, з паузою).
 * 429/5xx повторює fetchJson; 404/410 кешується як «Невідомо».
 * Після зупинки (AbortSignal) уже отримані країни лишаються в кеші.
 */
async function loadChessComCountries(
  queue: string[],
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<void> {
  const store = stores.chesscom;
  const total = queue.length;
  let done = 0;
  let sinceSave = 0;
  let fatal: unknown = null;

  const worker = async () => {
    while (queue.length && !signal.aborted && !fatal) {
      const u = queue.shift()!;
      try {
        const profile = await fetchJson<{ country?: string }>(`${BASE}/${encodeURIComponent(u)}`, signal);
        const code = parseCountryCode(profile.country);
        store.remember(u, code && countryInfo(code).code !== UNKNOWN ? code : UNKNOWN);
      } catch (e) {
        if (isAbort(e)) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 410)) store.remember(u, UNKNOWN);
        else {
          fatal = e;
          return;
        }
      }
      done++;
      if (++sinceSave >= SAVE_EVERY) {
        store.persist();
        sinceSave = 0;
      }
      if (!signal.aborted) onProgress(done, total);
      if (queue.length) await sleep(PAUSE_MS);
    }
  };

  try {
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  } finally {
    store.persist();
  }
  if (fatal) throw fatal;
}

/**
 * Lichess: POST /api/users пачками по 300 нікнеймів, послідовно з паузою.
 * Закриті й неіснуючі акаунти відповідь просто пропускає → кешуємо як «Не вказано».
 */
async function loadLichessCountries(
  queue: string[],
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<void> {
  const store = stores.lichess;
  const total = queue.length;
  let done = 0;
  try {
    for (let i = 0; i < queue.length && !signal.aborted; i += LICHESS_CHUNK) {
      const chunk = queue.slice(i, i + LICHESS_CHUNK);
      let users;
      try {
        users = await fetchLichessUsers(chunk, signal);
      } catch (e) {
        if (isAbort(e)) return;
        throw e;
      }
      const byId = new Map(users.map((u) => [u.id, u]));
      for (const id of chunk) {
        const p = byId.get(id)?.profile;
        store.remember(id, parseLichessFlag(p?.flag || p?.country));
      }
      done += chunk.length;
      store.persist();
      if (!signal.aborted) onProgress(done, total);
      if (i + LICHESS_CHUNK < queue.length) await sleep(LICHESS_PAUSE_MS);
    }
  } finally {
    store.persist();
  }
}

export async function loadCountries(
  platform: Platform,
  usernames: string[],
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<void> {
  const store = stores[platform];
  const queue = usernames.filter((u) => !store.has(u));
  onProgress(0, queue.length);
  if (platform === "lichess") await loadLichessCountries(queue, onProgress, signal);
  else await loadChessComCountries(queue, onProgress, signal);
}

// ---------- агрегація ----------

export interface CountryStats {
  rows: Row[];
  coveredGames: number;
}

/** Групує лише партії, для суперників яких країна вже відома (з кешу). */
export function countryRows(games: PlayerGame[], platform: Platform): CountryStats {
  const map = new Map<string, Row>();
  let covered = 0;
  for (const g of games) {
    const raw = getCountry(platform, g.opponentUsername);
    if (raw === undefined) continue;
    const info = raw === UNKNOWN ? unknownInfo(platform) : countryInfo(raw);
    let r = map.get(info.code);
    if (!r) {
      r = { id: info.code, label: info.name, icon: info.flag, order: 0, ...emptyTally() };
      map.set(info.code, r);
    }
    addGame(r, g);
    covered++;
  }
  return { rows: [...map.values()], coveredGames: covered };
}
