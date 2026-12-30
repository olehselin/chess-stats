// Стріки перемог/поразок і остання форма гравця — з уже відфільтрованих партій.

import type { NormalizedGame, Outcome } from "./core";

export interface Streak {
  length: number;
  /** Час першої й останньої партії серії; немає, якщо length = 0. */
  startMs?: number;
  endMs?: number;
}

/** Серія без поразок (перемоги + нічиї). */
export interface UnbeatenRun {
  count: number;
  wins: number;
  draws: number;
}

export interface UnbeatenStreak extends UnbeatenRun {
  /** Немає, якщо count = 0. */
  startMs?: number;
  endMs?: number;
}

export interface UnbeatenStats {
  /** wins + draws */
  unbeatenCount: number;
  total: number;
  /** 0–100 */
  unbeatenRate: number;
}

export interface Streaks {
  longestWinStreak: Streak;
  longestLossStreak: Streak;
  /** Найдовша серія без поразок; переривається лише поразкою. За рівної довжини — новіша. */
  longestUnbeatenStreak: UnbeatenStreak;
  /** Від найновішої партії назад до першої поразки; count = 0, якщо остання партія програна. */
  currentUnbeatenStreak: UnbeatenRun;
  unbeatenStats: UnbeatenStats;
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
  // Серія без поразок: окремий лічильник, бо нічия її не перериває.
  let unbeaten: UnbeatenRun = { count: 0, wins: 0, draws: 0 };
  let unbeatenStart = 0;
  let longestUnbeaten: UnbeatenStreak = { count: 0, wins: 0, draws: 0 };
  let losses = 0;
  for (const g of sorted) {
    if (g.result === "loss") {
      losses++;
      unbeaten = { count: 0, wins: 0, draws: 0 };
    } else {
      if (unbeaten.count === 0) unbeatenStart = g.endTimeMs;
      unbeaten = {
        count: unbeaten.count + 1,
        wins: unbeaten.wins + (g.result === "win" ? 1 : 0),
        draws: unbeaten.draws + (g.result === "draw" ? 1 : 0),
      };
      if (unbeaten.count >= longestUnbeaten.count) {
        longestUnbeaten = { ...unbeaten, startMs: unbeatenStart, endMs: g.endTimeMs };
      }
    }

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
    longestUnbeatenStreak: longestUnbeaten,
    currentUnbeatenStreak: unbeaten,
    unbeatenStats: {
      unbeatenCount: sorted.length - losses,
      total: sorted.length,
      unbeatenRate: sorted.length ? ((sorted.length - losses) / sorted.length) * 100 : 0,
    },
    currentStreak: runType ? { type: runType, length: runLen } : null,
    recentGames: sorted.slice(-RECENT_COUNT),
  };
}
