// Історія успішно завантажених нікнеймів — окремо для кожної платформи.

import type { Platform } from "./core";

const STORAGE_KEY = "primemove_recent_users";
export const MAX_RECENT = 8;

export type RecentUsers = Record<Platform, string[]>;

const empty = (): RecentUsers => ({ chesscom: [], lichess: [] });

function clean(list: unknown): string[] {
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, MAX_RECENT) : [];
}

export function loadRecent(): RecentUsers {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty();
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return empty();
    const d = data as Partial<Record<Platform, unknown>>;
    return { chesscom: clean(d.chesscom), lichess: clean(d.lichess) };
  } catch {
    // приватний режим, пошкоджений JSON тощо — просто без історії
    return empty();
  }
}

function save(r: RecentUsers) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(r));
  } catch {
    // сховище недоступне або переповнене — історія лишається лише в пам'яті
  }
}

/** Додає нік нагору (без урахування регістру; зберігає актуальне написання), не більше MAX_RECENT. */
export function addRecent(r: RecentUsers, platform: Platform, username: string): RecentUsers {
  const key = username.toLowerCase();
  const list = [username, ...r[platform].filter((u) => u.toLowerCase() !== key)].slice(0, MAX_RECENT);
  if (list.length === r[platform].length && list.every((u, i) => u === r[platform][i])) return r;
  const next = { ...r, [platform]: list };
  save(next);
  return next;
}

export function removeRecent(r: RecentUsers, platform: Platform, username: string): RecentUsers {
  const key = username.toLowerCase();
  const next = { ...r, [platform]: r[platform].filter((u) => u.toLowerCase() !== key) };
  save(next);
  return next;
}
