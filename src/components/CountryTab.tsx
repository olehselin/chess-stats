import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, type Platform } from "../lib/core";
import { BATCH_LIMIT, countryRows, getCountry, loadCountries, UNKNOWN } from "../lib/countries";
import { MIN_SAMPLE, score, type PlayerGame, type Row } from "../lib/stats";
import { Segmented } from "./Controls";
import { ProgressBar } from "./Notice";
import { StatsTable } from "./StatsTable";

type CountrySort = "games" | "score" | "name";

const SORT_OPTIONS = [
  { value: "games" as const, label: "За кількістю ігор" },
  { value: "score" as const, label: "За Score %" },
  { value: "name" as const, label: "За назвою" },
];

const SEARCH_THRESHOLD = 8;
const collator = new Intl.Collator("uk");

function InsightCard({
  title,
  row,
  value,
  tone,
  empty,
}: {
  title: string;
  row: Row | null;
  value: (r: Row) => string;
  tone: "neutral" | "good" | "bad";
  empty: string;
}) {
  const styles = {
    neutral: "border-slate-200 bg-white text-slate-800",
    good: "border-emerald-200 bg-emerald-50 text-emerald-800",
    bad: "border-rose-200 bg-rose-50 text-rose-800",
  }[tone];
  return (
    <div className={`min-w-0 rounded-xl border px-4 py-3 ${styles}`}>
      <div className="text-xs font-medium uppercase tracking-wide opacity-70">{title}</div>
      {row ? (
        <div className="mt-0.5 truncate text-sm font-semibold">
          <span aria-hidden>{row.icon} </span>
          {row.label} <span className="font-normal opacity-70">· {value(row)}</span>
        </div>
      ) : (
        <div className="mt-0.5 text-sm opacity-70">{empty}</div>
      )}
    </div>
  );
}

export function CountryTab({ games, platform }: { games: PlayerGame[]; platform: Platform }) {
  // Перерендер після оновлення кешу країн (кеш живе поза React).
  const [cacheVersion, setCacheVersion] = useState(0);
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [sort, setSort] = useState<CountrySort>("games");
  const [query, setQuery] = useState("");
  const ctrlRef = useRef<AbortController | null>(null);

  useEffect(() => () => ctrlRef.current?.abort(), []);

  // Унікальні суперники, від найсвіжішої партії до найстарішої.
  const opponents = useMemo(() => {
    const latest = new Map<string, number>();
    for (const g of games) {
      const t = latest.get(g.opponentUsername);
      if (t === undefined || g.endTimeMs > t) latest.set(g.opponentUsername, g.endTimeMs);
    }
    return [...latest].sort((a, b) => b[1] - a[1]).map(([u]) => u);
  }, [games]);

  const uncached = useMemo(
    () => opponents.filter((u) => getCountry(platform, u) === undefined),
    [opponents, platform, cacheVersion],
  );
  const cachedCount = opponents.length - uncached.length;

  const stats = useMemo(() => countryRows(games, platform), [games, platform, cacheVersion]);

  const loading = progress !== null;

  const start = () => {
    const batch = uncached.slice(0, BATCH_LIMIT[platform]);
    if (!batch.length) return;
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setError(null);
    setStopped(false);
    setProgress({ loaded: 0, total: batch.length });
    loadCountries(
      platform,
      batch,
      (loaded, total) => {
        if (ctrl.signal.aborted) return;
        setProgress({ loaded, total });
        setCacheVersion((v) => v + 1);
      },
      ctrl.signal,
    )
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setError(
          e instanceof ApiError
            ? e.message
            : "Не вдалося завантажити профілі суперників. Спробуйте ще раз трохи пізніше.",
        );
      })
      .finally(() => {
        if (ctrlRef.current === ctrl) {
          ctrlRef.current = null;
          setProgress(null);
          setCacheVersion((v) => v + 1);
        }
      });
  };

  const stop = () => {
    ctrlRef.current?.abort();
    ctrlRef.current = null;
    setProgress(null);
    setStopped(true);
    setCacheVersion((v) => v + 1);
  };

  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("uk");
    const filtered = q ? stats.rows.filter((r) => r.label.toLocaleLowerCase("uk").includes(q)) : stats.rows;
    const byName = (a: Row, b: Row) => collator.compare(a.label, b.label);
    const sorted = [...filtered];
    if (sort === "name") sorted.sort(byName);
    else if (sort === "score") sorted.sort((a, b) => score(b) - score(a) || b.games - a.games || byName(a, b));
    else sorted.sort((a, b) => b.games - a.games || byName(a, b));
    // «Невідомо» завжди в кінці
    return [...sorted.filter((r) => r.id !== UNKNOWN), ...sorted.filter((r) => r.id === UNKNOWN)];
  }, [stats.rows, sort, query]);

  const known = stats.rows.filter((r) => r.id !== UNKNOWN);
  const mostPlayed = [...known].sort((a, b) => b.games - a.games)[0] ?? null;
  const eligible = known.filter((r) => r.games >= MIN_SAMPLE).sort((a, b) => score(b) - score(a));
  const best = eligible[0] ?? null;
  const worst = eligible.length >= 2 ? eligible[eligible.length - 1] : null;
  const emptyEligible = `Недостатньо даних (потрібно ≥ ${MIN_SAMPLE} партій)`;

  const firstLoad = cachedCount === 0;

  return (
    <div className="space-y-4">
      {/* Панель завантаження */}
      {loading ? (
        <ProgressBar
          progress={progress}
          format={(p) => `Перевірено ${p.loaded} з ${p.total} суперників`}
          action={
            <button
              type="button"
              onClick={stop}
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Зупинити
            </button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <div className="font-medium">
              Унікальних суперників у вибірці: <span className="tabular-nums">{opponents.length}</span>
            </div>
            <div className="text-slate-500">
              Країну вже знаємо для <span className="tabular-nums">{cachedCount}</span>
              {uncached.length > 0 && (
                <>
                  {" "}
                  · ще не перевірено <span className="tabular-nums">{uncached.length}</span>
                </>
              )}
              .{" "}
              {platform === "lichess"
                ? "Профілі запитуються пачками по 300 суперників, результати зберігаються в браузері."
                : "Кожен суперник — окремий запит до профілю, результати зберігаються в браузері."}
            </div>
            {uncached.length > BATCH_LIMIT[platform] && (
              <div className="mt-1 text-xs text-slate-400">
                Завантажуємо по {BATCH_LIMIT[platform]}, починаючи із суперників з найсвіжіших партій.
              </div>
            )}
            {platform === "lichess" && (
              <div className="mt-1 text-xs text-slate-400">
                На Lichess прапор у профілі необовʼязковий, тому багато суперників можуть бути без країни — вони
                потраплять у «Не вказано / Інше».
              </div>
            )}
            {stopped && uncached.length > 0 && (
              <div className="mt-1 text-xs text-amber-700">Зупинено. Нижче — статистика за вже перевіреними суперниками.</div>
            )}
          </div>
          {uncached.length > 0 && (
            <button
              type="button"
              onClick={start}
              className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
            >
              {firstLoad
                ? "Завантажити статистику по країнах"
                : `Довантажити ще ${Math.min(BATCH_LIMIT[platform], uncached.length)}`}
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error} Уже перевірені суперники збережені.
        </div>
      )}

      {stats.coveredGames > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <InsightCard
              title="Найчастіше граєш проти"
              row={mostPlayed}
              tone="neutral"
              value={(r) => `${r.games} ігор`}
              empty="Немає даних"
            />
            <InsightCard
              title="Найкращий Score %"
              row={best}
              tone="good"
              value={(r) => `${score(r).toFixed(1)}% (${r.games} ігор)`}
              empty={emptyEligible}
            />
            <InsightCard
              title="Найскладніші суперники"
              row={worst}
              tone="bad"
              value={(r) => `${score(r).toFixed(1)}% (${r.games} ігор)`}
              empty={emptyEligible}
            />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <Segmented label="Сортування" value={sort} options={SORT_OPTIONS} onChange={setSort} />
            {stats.rows.length > SEARCH_THRESHOLD && (
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Пошук країни…"
                aria-label="Пошук країни"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm shadow-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 sm:w-56"
              />
            )}
          </div>

          {rows.length ? (
            <StatsTable rows={rows} groupLabel="Країна" externalOrder />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">
              Країн за запитом «{query}» не знайдено.
            </div>
          )}

          <p className="text-xs text-slate-400">
            Враховано {stats.coveredGames} з {games.length} партій — тих, де країну суперника вже визначено. Країна береться
            з поточного профілю суперника. Рядки з менш ніж {MIN_SAMPLE} іграми приглушено й не беруть участі в інсайтах
            Score %.{" "}
            {platform === "lichess"
              ? "«Не вказано / Інше» — прапор у профілі не обрано, обрано кастомний (напр. піратський) або акаунт закрито."
              : "«Невідомо» — профіль закритий або країну не вказано."}{" "}
            Прапори:{" "}
            <a href="https://github.com/twitter/twemoji" target="_blank" rel="noreferrer" className="underline">
              Twemoji
            </a>{" "}
            (CC BY 4.0).
          </p>
        </>
      )}
    </div>
  );
}
