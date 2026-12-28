// Стріки перемог/поразок і остання форма гравця — з уже відфільтрованих партій.

import type { NormalizedGame, Outcome } from "./core";

export interface Streak {
  length: number;
  /** Час першої й останньої партії серії; немає, якщо length = 0. */
  startMs?: number;
  endMs?: number;
}

export interface Streaks {
  longestWinStreak: Streak;
  longestLossStreak: Streak;
  /** Серія з найновішої партії назад; null, якщо ігор немає. */
  currentStreak: { type: Outcome; length: number } | null;
  /** Останні до 10 партій: від старішої до найновішої (найсвіжіша — справа). */
  recentGames: NormalizedGame[];
}

export const RECENT_COUNT = 10;

/**
 * Нічия перериває і серію перемог, і серію поразок. За рівної довжини — свіжіша серія.
 * Платформи віддають партії в різному порядку, тож спершу сортуємо копію за endTimeMs.
 */
export function calculateStreaks(games: NormalizedGame[]): Streaks {
  const sorted = [...games].sort((a, b) => a.endTimeMs - b.endTimeMs);
  const longest: Record<"win" | "loss", Streak> = { win: { length: 0 }, loss: { length: 0 } };

  let runType: Outcome | null = null;
  let runLen = 0;
  let runStart = 0;
  for (const g of sorted) {
    if (g.result === runType) runLen++;
    else {
      runType = g.result;
      runLen = 1;
      runStart = g.endTimeMs;
    }
    if (runType !== "draw" && runLen >= longest[runType].length) {
      longest[runType] = { length: runLen, startMs: runStart, endMs: g.endTimeMs };
    }
  }

  return {
    longestWinStreak: longest.win,
    longestLossStreak: longest.loss,
    currentStreak: runType ? { type: runType, length: runLen } : null,
    recentGames: sorted.slice(-RECENT_COUNT),
  };
}
