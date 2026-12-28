// Performance Rating — рівень гри за формулою Ело з рейтингів суперників і набраних очок.

import type { NormalizedGame, Outcome } from "./core";

/** Одна партія для розрахунку: рейтинг суперника, власний рейтинг, очки (1 / ½ / 0). */
export interface PerfSample {
  opp: number;
  own: number;
  points: number;
}

export interface Performance {
  performance: number;
  /** Середній власний рейтинг у цих партіях (округлений). */
  avgUserRating: number;
  /** performance − avgUserRating */
  delta: number;
  sampleSize: number;
  /** ≥ RELIABLE_SAMPLE партій */
  isReliable: boolean;
}

export const RELIABLE_SAMPLE = 5;
/** Менше — у Summary замість числа «—». */
export const MIN_PERF_SAMPLE = 3;

const POINTS: Record<Outcome, number> = { win: 1, draw: 0.5, loss: 0 };

export function perfSample(g: Pick<NormalizedGame, "opponentRating" | "userRating" | "result">): PerfSample | null {
  return g.opponentRating > 0 && g.userRating > 0
    ? { opp: g.opponentRating, own: g.userRating, points: POINTS[g.result] }
    : null;
}

const expected = (r: number, opp: number) => 1 / (1 + 10 ** ((opp - r) / 400));

export function performanceFromSamples(samples: PerfSample[]): Performance | null {
  const total = samples.length;
  if (!total) return null;
  let actual = 0;
  let oppSum = 0;
  let ownSum = 0;
  for (const s of samples) {
    actual += s.points;
    oppSum += s.opp;
    ownSum += s.own;
  }
  const avgOpp = oppSum / total;
  const avgUserRating = Math.round(ownSum / total);

  let perf: number;
  if (actual === total) perf = avgOpp + 400;
  else if (actual === 0) perf = avgOpp - 400;
  else {
    // Сума очікуваних очок монотонно зростає з R — шукаємо R, за якого вона дорівнює набраним очкам.
    let lo = 100;
    let hi = 4000;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      let sum = 0;
      for (const s of samples) sum += expected(mid, s.opp);
      if (sum < actual) lo = mid;
      else hi = mid;
    }
    // Захист від аномалій на малих вибірках
    perf = Math.min(avgOpp + 400, Math.max(avgOpp - 400, (lo + hi) / 2));
  }
  const performance = Math.round(perf);
  return {
    performance,
    avgUserRating,
    delta: performance - avgUserRating,
    sampleSize: total,
    isReliable: total >= RELIABLE_SAMPLE,
  };
}

export function calculatePerformanceRating(games: NormalizedGame[]): Performance | null {
  const samples: PerfSample[] = [];
  for (const g of games) {
    const s = perfSample(g);
    if (s) samples.push(s);
  }
  return performanceFromSamples(samples);
}

/** «+74», «−32», «0» */
export function formatDelta(d: number): string {
  return d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "0";
}

export const PERF_TOOLTIP =
  "Рівень гри, розрахований за формулою Ело на основі рейтингів твоїх суперників та набраних очок у цих партіях";
