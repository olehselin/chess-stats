import { PERIOD_DAYS, type Game, type Period } from "./api";

export type Outcome = "win" | "draw" | "loss";
export type TimeClass = "rapid" | "blitz" | "bullet" | "daily";
export type ColorFilter = "all" | "white" | "black";
export type Step = 50 | 100;

export interface Filters {
  period: Period;
  timeClass: TimeClass;
  color: ColorFilter;
  ratedOnly: boolean;
  step: Step;
}

export const DEFAULT_FILTERS: Filters = {
  period: "30d",
  timeClass: "rapid",
  color: "all",
  ratedOnly: true,
  step: 100,
};

const DRAW_RESULTS = new Set([
  "agreed",
  "repetition",
  "stalemate",
  "insufficient",
  "50move",
  "timevsinsufficient",
]);

export function toOutcome(result: string): Outcome {
  if (result === "win") return "win";
  if (DRAW_RESULTS.has(result)) return "draw";
  return "loss";
}

export interface Tally {
  games: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface Bucket extends Tally {
  from: number;
  to: number;
}

export interface Stats extends Tally {
  avgOpponent: number | null;
  avgOwn: number | null;
  buckets: Bucket[];
}

export function score(t: Tally): number {
  return t.games ? ((t.wins + 0.5 * t.draws) / t.games) * 100 : 0;
}

export function pct(n: number, total: number): number {
  return total ? (n / total) * 100 : 0;
}

export function computeStats(
  games: Game[],
  username: string,
  f: Filters,
  now = Date.now(),
): Stats {
  const me = username.toLowerCase();
  const days = PERIOD_DAYS[f.period];
  const cutoffSec = days === null ? -Infinity : (now - days * 86_400_000) / 1000;

  const map = new Map<number, Bucket>();
  const total: Tally = { games: 0, wins: 0, draws: 0, losses: 0 };
  let oppSum = 0;
  let ownSum = 0;

  for (const g of games) {
    if (g.end_time < cutoffSec) continue;
    if (g.rules !== "chess") continue;
    if (g.time_class !== f.timeClass) continue;
    if (f.ratedOnly && g.rated !== true) continue;

    const isWhite = g.white.username.toLowerCase() === me;
    const isBlack = g.black.username.toLowerCase() === me;
    if (!isWhite && !isBlack) continue;
    if (f.color === "white" && !isWhite) continue;
    if (f.color === "black" && !isBlack) continue;

    const mine = isWhite ? g.white : g.black;
    const opp = isWhite ? g.black : g.white;
    if (typeof opp.rating !== "number") continue;

    const from = Math.floor(opp.rating / f.step) * f.step;
    let b = map.get(from);
    if (!b) {
      b = { from, to: from + f.step - 1, games: 0, wins: 0, draws: 0, losses: 0 };
      map.set(from, b);
    }

    const o = toOutcome(mine.result);
    for (const t of [b, total]) {
      t.games++;
      if (o === "win") t.wins++;
      else if (o === "draw") t.draws++;
      else t.losses++;
    }
    oppSum += opp.rating;
    ownSum += mine.rating;
  }

  return {
    ...total,
    avgOpponent: total.games ? Math.round(oppSum / total.games) : null,
    avgOwn: total.games ? Math.round(ownSum / total.games) : null,
    buckets: [...map.values()],
  };
}
