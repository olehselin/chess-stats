// «Фінали»: як закінчуються партії — розклад причин і короткий профіль стилю.

import type { Termination } from "./core";
import { MIN_SAMPLE, type PlayerGame } from "./stats";

export type Counts = Record<Termination, number>;

const emptyCounts = (): Counts => ({
  checkmate: 0,
  resignation: 0,
  timeout: 0,
  abandoned: 0,
  stalemate: 0,
  repetition: 0,
  insufficient: 0,
  agreed: 0,
  fifty_move: 0,
  time_vs_insufficient: 0,
  draw_other: 0,
  other: 0,
});

export interface Finals {
  wins: Counts;
  losses: Counts;
  draws: Counts;
  totals: { wins: number; losses: number; draws: number };
}

export function finals(games: PlayerGame[]): Finals {
  const f: Finals = {
    wins: emptyCounts(),
    losses: emptyCounts(),
    draws: emptyCounts(),
    totals: { wins: 0, losses: 0, draws: 0 },
  };
  for (const g of games) {
    if (g.result === "win") {
      f.wins[g.termination]++;
      f.totals.wins++;
    } else if (g.result === "loss") {
      f.losses[g.termination]++;
      f.totals.losses++;
    } else {
      f.draws[g.termination]++;
      f.totals.draws++;
    }
  }
  return f;
}

export interface ReasonRow {
  id: Termination;
  label: string;
  count: number;
  pct: number;
}

const WIN_REASONS: [Termination, string][] = [
  ["resignation", "Здача суперника"],
  ["checkmate", "Мат"],
  ["timeout", "По часу"],
  ["abandoned", "Суперник покинув гру"],
  ["other", "Інше"],
];

const LOSS_REASONS: [Termination, string][] = [
  ["resignation", "Здача"],
  ["checkmate", "Мат"],
  ["timeout", "По часу"],
  ["abandoned", "Вихід з гри"],
  ["other", "Інше"],
];

const DRAW_REASONS: [Termination, string][] = [
  ["stalemate", "Пат"],
  ["repetition", "Повторення ходів"],
  ["insufficient", "Недостатньо фігур"],
  ["agreed", "За угодою"],
  ["fifty_move", "Правило 50 ходів"],
  ["time_vs_insufficient", "Час проти нестачі фігур"],
  ["draw_other", "Інші нічиї"],
];

function rows(defs: [Termination, string][], counts: Counts, total: number, keep: (t: Termination, n: number) => boolean) {
  return defs
    .filter(([t]) => keep(t, counts[t]))
    .map(([id, label]) => ({ id, label, count: counts[id], pct: total ? (counts[id] / total) * 100 : 0 }));
}

/** «Інше» лише якщо > 0. */
export const winRows = (f: Finals) => rows(WIN_REASONS, f.wins, f.totals.wins, (t, n) => t !== "other" || n > 0);
export const lossRows = (f: Finals) => rows(LOSS_REASONS, f.losses, f.totals.losses, (t, n) => t !== "other" || n > 0);
/** Нічиї: лише причини, які траплялися. */
export const drawRows = (f: Finals) => rows(DRAW_REASONS, f.draws, f.totals.draws, (_, n) => n > 0);

// ---------- профіль фіналів ----------

export const NOT_ENOUGH = "Замало ігор для висновку";

export interface Verdict {
  text: string;
  tone: "good" | "bad" | "neutral";
}

export interface FlagBalance {
  won: number;
  lost: number;
  diff: number;
  verdict: Verdict;
}

/** Баланс по часу: перемоги vs поразки за прапорцем. */
export function flagBalance(f: Finals): FlagBalance {
  const won = f.wins.timeout;
  const lost = f.losses.timeout;
  const diff = won - lost;
  const total = won + lost;
  let verdict: Verdict;
  if (total < MIN_SAMPLE) verdict = { text: NOT_ENOUGH, tone: "neutral" };
  else if (Math.abs(diff) <= Math.max(1, total * 0.15)) verdict = { text: "Рівний баланс по часу", tone: "neutral" };
  else if (diff > 0 && f.totals.wins && won / f.totals.wins >= 0.15)
    verdict = { text: "Вмієш тиснути годинником і рубати прапорці", tone: "good" };
  else if (diff < 0) verdict = { text: "Цейтнот забирає очки — варто прискоритись", tone: "bad" };
  else verdict = { text: "Рівний баланс по часу", tone: "neutral" };
  return { won, lost, diff, verdict };
}

export interface Resilience {
  resignPct: number;
  matePct: number;
  losses: number;
  verdict: Verdict;
}

/** Стійкість: як часто поразка — це здача, а як часто — отриманий мат. */
export function resilience(f: Finals): Resilience {
  const losses = f.totals.losses;
  const resignPct = losses ? (f.losses.resignation / losses) * 100 : 0;
  const matePct = losses ? (f.losses.checkmate / losses) * 100 : 0;
  let verdict: Verdict;
  if (losses < MIN_SAMPLE) verdict = { text: NOT_ENOUGH, tone: "neutral" };
  else if (resignPct > 70 && matePct < 15)
    verdict = { text: "Здаєшся досить рано — інколи варто дати супернику шанс помилитись", tone: "bad" };
  else if (matePct > 45) verdict = { text: "Боєць до кінця — дограєш партії до мату", tone: "good" };
  else verdict = { text: "Збалансовано відчуваєш момент, коли позиція безнадійна", tone: "neutral" };
  return { resignPct, matePct, losses, verdict };
}

const FINISHERS: [Termination, string][] = [
  ["checkmate", "Мат"],
  ["resignation", "Здача суперника"],
  ["timeout", "Час"],
];

export interface MainFinisher {
  label: string;
  count: number;
  pct: number;
}

/** Найчастіший спосіб перемоги серед мату, здачі й часу; null, якщо перемог < 5. */
export function mainFinisher(f: Finals): MainFinisher | null {
  if (f.totals.wins < MIN_SAMPLE) return null;
  let best: MainFinisher | null = null;
  for (const [t, label] of FINISHERS) {
    const count = f.wins[t];
    if (count > 0 && (!best || count > best.count)) best = { label, count, pct: (count / f.totals.wins) * 100 };
  }
  return best;
}

export interface MirrorRow {
  label: string;
  won: number;
  lost: number;
  diff: number;
}

/** «Ти vs Суперники»: скільки разів виграв і програв кожним із трьох головних способів. */
export function mirror(f: Finals): MirrorRow[] {
  return FINISHERS.map(([t]) => ({
    label: t === "checkmate" ? "Мат" : t === "resignation" ? "Здача" : "Час",
    won: f.wins[t],
    lost: f.losses[t],
    diff: f.wins[t] - f.losses[t],
  }));
}
