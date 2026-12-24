// Країни суперників: профілі Chess.com, кеш username → код країни в localStorage,
// безпечна черга запитів, назви через Intl.DisplayNames і emoji-прапори.

import { ApiError, BASE, fetchJson, isAbort, sleep } from "./api";
import { emptyTally, type PlayerGame, type Row } from "./stats";

/** Маркер «профіль недоступний / країна невідома». */
export const UNKNOWN = "?";

const STORAGE_KEY = "primemove:opponent-countries:v1";
const MAX_ENTRIES = 15_000; // ~300 КБ JSON: достатньо, і сховище не переповнюється
const CONCURRENCY = 3;
const PAUSE_MS = 175;
const SAVE_EVERY = 20;

export const BATCH_LIMIT = 200;

// ---------- кеш ----------

const cache = new Map<string, string>(); // порядок вставки = від найстарішого до найновішого
let loaded = false;

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries)) return;
    for (const e of entries) {
      if (Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string") cache.set(e[0], e[1]);
    }
  } catch {
    // пошкоджений або недоступний localStorage: працюємо лише з пам'яттю
  }
}

export function getCountry(username: string): string | undefined {
  ensureLoaded();
  return cache.get(username);
}

function remember(username: string, code: string) {
  cache.delete(username);
  cache.set(username, code);
  while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!);
}

function persist() {
  let entries = [...cache];
  for (;;) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
      return;
    } catch {
      // QuotaExceeded: відкидаємо найстаріші записи й пробуємо ще раз
      if (entries.length < 100) return;
      entries = entries.slice(Math.floor(entries.length / 2));
    }
  }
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

// Нестандартні коди Chess.com
const SPECIAL: Record<string, { name: string; flag: string }> = {
  XX: { name: "Міжнародний", flag: "🌍" },
  XE: { name: "Англія", flag: tagFlag("gbeng") },
  XS: { name: "Шотландія", flag: tagFlag("gbsct") },
  XW: { name: "Уельс", flag: tagFlag("gbwls") },
  EU: { name: "Європейський Союз", flag: regionalFlag("EU") },
  XK: { name: "Косово", flag: regionalFlag("XK") },
  XA: { name: "Канарські острови", flag: regionalFlag("IC") },
  XB: { name: "Країна Басків", flag: "🏳️" },
  XC: { name: "Каталонія", flag: "🏳️" },
  XG: { name: "Галісія", flag: "🏳️" },
};

const UNKNOWN_INFO = { code: UNKNOWN, name: "Невідомо", flag: "❔" };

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

// ---------- черга завантаження профілів ----------

/**
 * Завантажує профілі пачками (CONCURRENCY одночасно, з паузою).
 * 429/5xx повторює fetchJson; 404/410 кешується як «Невідомо».
 * Після зупинки (AbortSignal) уже отримані країни лишаються в кеші.
 */
export async function loadCountries(
  usernames: string[],
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<void> {
  ensureLoaded();
  const queue = usernames.filter((u) => !cache.has(u));
  const total = queue.length;
  let done = 0;
  let sinceSave = 0;
  let fatal: unknown = null;
  onProgress(0, total);

  const worker = async () => {
    while (queue.length && !signal.aborted && !fatal) {
      const u = queue.shift()!;
      try {
        const profile = await fetchJson<{ country?: string }>(`${BASE}/${encodeURIComponent(u)}`, signal);
        const code = parseCountryCode(profile.country);
        remember(u, code && countryInfo(code).code !== UNKNOWN ? code : UNKNOWN);
      } catch (e) {
        if (isAbort(e)) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 410)) remember(u, UNKNOWN);
        else {
          fatal = e;
          return;
        }
      }
      done++;
      if (++sinceSave >= SAVE_EVERY) {
        persist();
        sinceSave = 0;
      }
      if (!signal.aborted) onProgress(done, total);
      if (queue.length) await sleep(PAUSE_MS);
    }
  };

  try {
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  } finally {
    persist();
  }
  if (fatal) throw fatal;
}

// ---------- агрегація ----------

export interface CountryStats {
  rows: Row[];
  coveredGames: number;
}

/** Групує лише партії, для суперників яких країна вже відома (з кешу). */
export function countryRows(games: PlayerGame[]): CountryStats {
  const map = new Map<string, Row>();
  let covered = 0;
  for (const g of games) {
    const raw = getCountry(g.oppUsername);
    if (raw === undefined) continue;
    const info = countryInfo(raw);
    let r = map.get(info.code);
    if (!r) {
      r = { id: info.code, label: info.name, icon: info.flag, order: 0, ...emptyTally() };
      map.set(info.code, r);
    }
    r.games++;
    if (g.outcome === "win") r.wins++;
    else if (g.outcome === "draw") r.draws++;
    else r.losses++;
    covered++;
  }
  return { rows: [...map.values()], coveredGames: covered };
}
