// Єдина точка завантаження: обирає адаптер платформи, далі весь UI працює з NormalizedGame[].

import { loadChessCom, loadChessComFromCache } from "./chesscom";
import type { LoadResult, Period, Platform, Progress } from "./core";
import { loadLichess, loadLichessFromCache } from "./lichess";

export function loadFromCache(platform: Platform, username: string, period: Period): LoadResult | null {
  return platform === "lichess" ? loadLichessFromCache(username, period) : loadChessComFromCache(username, period);
}

export function loadGames(
  platform: Platform,
  username: string,
  period: Period,
  onProgress: (p: Progress) => void,
  signal: AbortSignal,
  stop: AbortSignal,
  force: boolean,
): Promise<LoadResult> {
  return platform === "lichess"
    ? loadLichess(username, period, onProgress, signal, stop, force)
    : loadChessCom(username, period, onProgress, signal, force);
}
