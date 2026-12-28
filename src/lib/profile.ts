// Профіль гравця (аватар, титул, країна) — окремим запитом, який ніколи не блокує статистику.

import { useEffect, useLayoutEffect, useState } from "react";
import { BASE, fetchJson } from "./chesscom";
import { isAbort, type Platform } from "./core";
import { countryInfo, parseCountryCode, parseLichessFlag, UNKNOWN } from "./countries";
import { LICHESS } from "./lichess";

export interface NormalizedProfile {
  username: string;
  avatarUrl?: string;
  title?: string;
  countryCode?: string;
  profileUrl: string;
}

export type ProfileState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; profile: NormalizedProfile }
  | { status: "error" };

/** Кеш у пам'яті на час сесії; ключ `${platform}:${username}`. */
const cache = new Map<string, NormalizedProfile>();
const key = (platform: Platform, username: string) => `${platform}:${username.toLowerCase()}`;

const nonEmpty = (s: unknown): string | undefined => (typeof s === "string" && s.trim() ? s.trim() : undefined);

interface ChessComPlayer {
  username?: string;
  avatar?: string;
  title?: string;
  country?: string;
  url?: string;
}

async function fetchChessComProfile(username: string, signal: AbortSignal): Promise<NormalizedProfile> {
  const d = await fetchJson<ChessComPlayer>(`${BASE}/${encodeURIComponent(username)}`, signal);
  // "https://api.chess.com/pub/country/UA" → "UA" (нестандартні XE/XX тощо теж підтримуються countryInfo)
  const code = parseCountryCode(d.country);
  return {
    username: nonEmpty(d.username) ?? username,
    avatarUrl: nonEmpty(d.avatar),
    title: nonEmpty(d.title),
    countryCode: code && countryInfo(code).code !== UNKNOWN ? code : undefined,
    profileUrl: nonEmpty(d.url) ?? `https://www.chess.com/member/${username}`,
  };
}

interface LichessUserFull {
  username?: string;
  title?: string;
  url?: string;
  profile?: { flag?: string; country?: string };
}

/**
 * Один короткий GET поза чергою стриму ігор, щоб профіль не чекав завершення завантаження.
 * Без повторів: якщо Lichess обмежить запити — просто покажемо монограму.
 */
async function fetchLichessProfile(username: string, signal: AbortSignal): Promise<NormalizedProfile> {
  const res = await fetch(`${LICHESS}/api/user/${encodeURIComponent(username)}`, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Lichess ${res.status}`);
  const d = (await res.json()) as LichessUserFull;
  const code = parseLichessFlag(d.profile?.flag || d.profile?.country); // кастомні «_…» → UNKNOWN
  return {
    username: nonEmpty(d.username) ?? username,
    avatarUrl: undefined, // на Lichess аватарок немає — завжди монограма
    title: nonEmpty(d.title),
    countryCode: code !== UNKNOWN ? code : undefined,
    profileUrl: nonEmpty(d.url) ?? `${LICHESS}/@/${username}`,
  };
}

export function fetchProfile(platform: Platform, username: string, signal: AbortSignal) {
  return platform === "lichess" ? fetchLichessProfile(username, signal) : fetchChessComProfile(username, signal);
}

/**
 * Профіль паралельно з іграми: власний AbortController, скасування при новому пошуку чи зміні платформи.
 * Кешований профіль з'являється синхронно (useLayoutEffect) — без skeleton-блимання.
 */
export function useProfile(platform: Platform, username: string): ProfileState {
  const [state, setState] = useState<ProfileState>({ status: "idle" });

  useLayoutEffect(() => {
    if (!username) {
      setState({ status: "idle" });
      return;
    }
    const hit = cache.get(key(platform, username));
    setState(hit ? { status: "ready", profile: hit } : { status: "loading" });
  }, [platform, username]);

  useEffect(() => {
    if (!username || cache.has(key(platform, username))) return;
    const ctrl = new AbortController();
    fetchProfile(platform, username, ctrl.signal).then(
      (profile) => {
        cache.set(key(platform, username), profile);
        if (!ctrl.signal.aborted) setState({ status: "ready", profile });
      },
      (e) => {
        if (!isAbort(e) && !ctrl.signal.aborted) setState({ status: "error" });
      },
    );
    return () => ctrl.abort();
  }, [platform, username]);

  return state;
}
