import { useMemo } from "react";
import type { Platform } from "../lib/core";
import {
  drawRows,
  finals,
  flagBalance,
  lossRows,
  mainFinisher,
  mirror,
  NOT_ENOUGH,
  resilience,
  winRows,
  type ReasonRow,
  type Verdict,
} from "../lib/finals";
import { gamesWord, type PlayerGame } from "../lib/stats";

type Accent = "win" | "loss" | "draw";

const ACCENT: Record<Accent, { title: string; bar: string; border: string; count: string }> = {
  win: { title: "text-emerald-700", bar: "bg-emerald-500", border: "border-t-emerald-500", count: "text-emerald-600" },
  loss: { title: "text-rose-700", bar: "bg-rose-500", border: "border-t-rose-500", count: "text-rose-600" },
  draw: { title: "text-slate-700", bar: "bg-slate-400", border: "border-t-slate-400", count: "text-slate-500" },
};

const VERDICT_TONE: Record<Verdict["tone"], string> = {
  good: "text-emerald-700",
  bad: "text-rose-700",
  neutral: "text-slate-500",
};

const pct = (x: number) => `${Math.round(x)}%`;

function signed(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

function deltaColor(n: number) {
  return n > 0 ? "text-emerald-600" : n < 0 ? "text-rose-600" : "text-slate-400";
}

function InsightCard({ title, children, verdict }: { title: string; children: React.ReactNode; verdict: Verdict }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
      <div className="mt-1 text-sm text-slate-800">{children}</div>
      <div className={`mt-1.5 text-xs font-medium ${VERDICT_TONE[verdict.tone]}`}>{verdict.text}</div>
    </div>
  );
}

function ReasonBlock({
  title,
  total,
  rows,
  accent,
  empty,
  note,
  className = "",
}: {
  title: string;
  total: number;
  rows: ReasonRow[];
  accent: Accent;
  empty: string;
  note?: string;
  className?: string;
}) {
  const a = ACCENT[accent];
  return (
    <section className={`rounded-xl border border-t-4 border-slate-200 bg-white p-4 shadow-sm ${a.border} ${className}`}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className={`text-sm font-semibold ${a.title}`}>{title}</h3>
        <span className={`text-sm font-semibold tabular-nums ${a.count}`}>
          {total} <span className="font-normal text-slate-400">{gamesWord(total)}</span>
        </span>
      </div>
      {total === 0 || rows.length === 0 ? (
        <div className="rounded-lg bg-slate-50 px-3 py-4 text-center text-sm text-slate-400">{empty}</div>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.id}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className={r.count ? "text-slate-700" : "text-slate-400"}>{r.label}</span>
                <span className="shrink-0 tabular-nums">
                  <span className={r.count ? "font-semibold text-slate-800" : "text-slate-400"}>{r.count}</span>
                  <span className="ml-1.5 inline-block w-10 text-right text-xs text-slate-400">{pct(r.pct)}</span>
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${a.bar}`} style={{ width: `${r.pct}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="mt-3 text-xs text-slate-400">{note}</p>}
    </section>
  );
}

export function FinalsTab({ games, platform }: { games: PlayerGame[]; platform: Platform }) {
  const f = useMemo(() => finals(games), [games]);
  const flag = flagBalance(f);
  const res = resilience(f);
  const finisher = mainFinisher(f);
  const mirrorRows = mirror(f);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Твій профіль фіналів</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <InsightCard title="Баланс по часу" verdict={flag.verdict}>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="tabular-nums">
                <span className="font-semibold text-emerald-600">{flag.won}</span> виграно ·{" "}
                <span className="font-semibold text-rose-600">{flag.lost}</span> програно
              </span>
              <span className={`text-base font-semibold tabular-nums ${deltaColor(flag.diff)}`}>{signed(flag.diff)}</span>
            </div>
          </InsightCard>
          <InsightCard title="Стійкість і здачі" verdict={res.verdict}>
            {res.losses ? (
              <span className="tabular-nums">
                Здача <span className="font-semibold">{pct(res.resignPct)}</span> · мат{" "}
                <span className="font-semibold">{pct(res.matePct)}</span>{" "}
                <span className="text-slate-400">
                  з {res.losses} {res.losses === 1 ? "поразки" : "поразок"}
                </span>
              </span>
            ) : (
              <span className="text-slate-400">Поразок немає</span>
            )}
          </InsightCard>
          <InsightCard
            title="Головний сценарій перемог"
            verdict={finisher ? { text: "Найчастіший спосіб твоїх перемог", tone: "good" } : { text: NOT_ENOUGH, tone: "neutral" }}
          >
            {finisher ? (
              <span className="tabular-nums">
                <span className="font-semibold">{finisher.label}</span> · {pct(finisher.pct)}{" "}
                <span className="text-slate-400">
                  ({finisher.count} {gamesWord(finisher.count)})
                </span>
              </span>
            ) : (
              <span className="text-slate-400">
                {f.totals.wins} {f.totals.wins === 1 ? "перемога" : "перемог"} за вибірку
              </span>
            )}
          </InsightCard>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <ReasonBlock title="Перемоги" total={f.totals.wins} rows={winRows(f)} accent="win" empty="Перемог немає" />
        <ReasonBlock title="Поразки" total={f.totals.losses} rows={lossRows(f)} accent="loss" empty="Поразок немає" />
        <ReasonBlock
          title="Нічиї"
          total={f.totals.draws}
          rows={drawRows(f)}
          accent="draw"
          empty="Нічиїх за цей період немає"
          className="lg:col-span-2"
          note={
            platform === "lichess"
              ? "Lichess API виділяє окремо лише «Пат», а повторення ходів, угоду й нестачу фігур об'єднує в «Інші нічиї»."
              : undefined
          }
        />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-2 text-sm font-semibold text-slate-700">Ти vs Суперники</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="py-1.5 font-medium">Спосіб</th>
              <th className="py-1.5 text-right font-medium">Ти виграв</th>
              <th className="py-1.5 text-right font-medium">Ти програв</th>
              <th className="py-1.5 text-right font-medium">Різниця</th>
            </tr>
          </thead>
          <tbody>
            {mirrorRows.map((r) => (
              <tr key={r.label} className="border-t border-slate-100">
                <td className="py-2 font-medium text-slate-700">{r.label}</td>
                <td className="py-2 text-right tabular-nums text-emerald-600">{r.won}</td>
                <td className="py-2 text-right tabular-nums text-rose-600">{r.lost}</td>
                <td className={`py-2 text-right font-semibold tabular-nums ${deltaColor(r.diff)}`}>
                  <span
                    className={`inline-block rounded px-1.5 ${
                      r.diff > 0 ? "bg-emerald-50" : r.diff < 0 ? "bg-rose-50" : ""
                    }`}
                  >
                    {signed(r.diff)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-400">
          Скільки разів ти завершив партію цим способом на свою користь проти скільки разів — суперник.
        </p>
      </section>
    </div>
  );
}
