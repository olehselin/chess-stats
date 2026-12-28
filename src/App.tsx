import { useEffect, useMemo, useRef, useState } from "react";
import { Controls, TIME_CLASS_LABEL, timeClassesFor } from "./components/Controls";
import { CountryTab } from "./components/CountryTab";
import { FinalsTab } from "./components/FinalsTab";
import { Logo } from "./components/Logo";
import { LoadingPanel, Notice, RefreshBadge } from "./components/Notice";
import { Spinner } from "./components/Spinner";
import { ProfileHeader } from "./components/PlayerAvatar";
import { RatingTab } from "./components/RatingTab";
import { StreaksBar } from "./components/StreaksBar";
import { Summary } from "./components/Summary";
import { TimeAndDaysTab } from "./components/TimeAndDaysTab";
import { UpdatedAt } from "./components/UpdatedAt";
import { UsernameInput } from "./components/UsernameInput";
import { addRecent, loadRecent, removeRecent } from "./lib/recentUsers";
import { useProfile } from "./lib/profile";
import { calculateStreaks } from "./lib/streaks";
import { isCorrespondence, PLATFORM_NAME, type Platform } from "./lib/core";
import { LICHESS } from "./lib/lichess";
import { DEFAULT_FILTERS, filterGames, gamesPerDay, summarize, type Filters } from "./lib/stats";
import { useGames } from "./lib/useGames";

const USERNAME_RE: Record<Platform, RegExp> = {
  chesscom: /^[a-z0-9_-]{3,25}$/i,
  lichess: /^[a-z0-9][a-z0-9_-]{1,29}$/i,
};

const USERNAME_HINT: Record<Platform, string> = {
  chesscom: "Нікнейм Chess.com — 3–25 символів: латинські літери, цифри, «_» або «-».",
  lichess: "Нікнейм Lichess — 2–30 символів: латинські літери, цифри, «_» або «-».",
};

const PLACEHOLDER: Record<Platform, string> = {
  chesscom: "Нікнейм на Chess.com, напр. hikaru",
  lichess: "Нікнейм на Lichess, напр. DrNykterstein",
};

const PLATFORMS: Platform[] = ["chesscom", "lichess"];

function profileUrl(platform: Platform, user: string) {
  return platform === "lichess" ? `${LICHESS}/@/${user}` : `https://www.chess.com/member/${user}`;
}

function readUserFromUrl() {
  return (new URLSearchParams(window.location.search).get("user") ?? "").trim().toLowerCase();
}

/** Без параметра — Chess.com (зворотна сумісність зі старими посиланнями). */
function readPlatformFromUrl(): Platform {
  return new URLSearchParams(window.location.search).get("platform") === "lichess" ? "lichess" : "chesscom";
}

function writeUrl(user: string, platform: Platform, push: boolean) {
  const url = new URL(window.location.href);
  if (user) url.searchParams.set("user", user);
  else url.searchParams.delete("user");
  if (platform === "lichess") url.searchParams.set("platform", platform);
  else url.searchParams.delete("platform");
  if (url.href === window.location.href) return;
  window.history[push ? "pushState" : "replaceState"](null, "", url);
}

/** Контроль часу, якого немає на іншій платформі (Daily ↔ Classical/Correspondence), скидаємо на Rapid. */
function fitFilters(f: Filters, platform: Platform): Filters {
  return timeClassesFor(platform).some((o) => o.value === f.timeClass) ? f : { ...f, timeClass: "rapid" };
}

const APP_NAME = "PrimeMove";
const APP_TITLE = `${APP_NAME} — Chess.com & Lichess Analytics`;

type Tab = "rating" | "time" | "finals" | "country";

function readTabFromUrl(): Tab {
  const t = new URLSearchParams(window.location.search).get("tab");
  return t === "time" || t === "finals" || t === "country" ? t : "rating";
}

const TABS: { id: Tab; label: string }[] = [
  { id: "rating", label: "За рейтингом суперника" },
  { id: "time", label: "Час і дні" },
  { id: "finals", label: "Фінали" },
  { id: "country", label: "За країнами" },
];

const PERIOD_TEXT: Record<Filters["period"], string> = {
  "7d": "за останні 7 днів",
  "30d": "за останні 30 днів",
  "90d": "за останні 90 днів",
  "1y": "за останній рік",
  all: "за весь час",
};

export default function App() {
  const [input, setInput] = useState(readUserFromUrl);
  const [username, setUsername] = useState(readUserFromUrl);
  const [platform, setPlatform] = useState<Platform>(readPlatformFromUrl);
  const [filters, setFilters] = useState<Filters>(() => fitFilters(DEFAULT_FILTERS, readPlatformFromUrl()));
  const [inputError, setInputError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>(readTabFromUrl);

  const { state, stop } = useGames(platform, username, filters.period, reloadKey);
  // Окремий незалежний запит: помилка чи затримка профілю не впливає на статистику.
  const profile = useProfile(platform, username);
  const [recent, setRecent] = useState(loadRecent);
  // Написання ніка так, як його ввели (username у стані — у нижньому регістрі).
  const typed = useRef<{ platform: Platform; spelling: string } | null>(null);

  // В історію — лише після успішного завантаження (без одруківок, 404 і помилок).
  const readyKey = state.status === "ready" ? `${state.platform}:${state.username}` : null;
  useEffect(() => {
    if (state.status !== "ready") return;
    const t = typed.current;
    const spelling =
      t && t.platform === state.platform && t.spelling.toLowerCase() === state.username ? t.spelling : state.username;
    setRecent((r) => addRecent(r, state.platform, spelling));
  }, [readyKey]); // лише коли з'являється новий успішний результат

  useEffect(() => {
    const onPop = () => {
      const u = readUserFromUrl();
      setInput(u);
      setUsername(u);
      const p = readPlatformFromUrl();
      setPlatform(p);
      setFilters((f) => fitFilters(f, p));
      setTab(readTabFromUrl());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    document.title = username ? `${username} (${PLATFORM_NAME[platform]}) — PrimeMove` : APP_TITLE;
  }, [username, platform]);

  // Дані на екрані: готові або попередні (під час довантаження того ж гравця).
  const data = state.status === "ready" ? state : state.status === "loading" ? state.previous : null;
  const refreshing = state.status === "loading" && data !== null;
  const games = useMemo(() => (data ? filterGames(data.games, filters) : null), [data, filters]);
  const stats = useMemo(() => (games ? summarize(games) : null), [games]);
  const perDay = useMemo(() => (games ? gamesPerDay(games, filters.period) : null), [games, filters.period]);
  const streaks = useMemo(() => (games ? calculateStreaks(games) : null), [games]);

  const switchTab = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "rating") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    if (t !== "time") url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
  };

  /**
   * Інша платформа — чистий старт: порожнє поле, без помилок і статистики, без user в URL.
   * Порожній username скасовує незавершене завантаження (AbortController у useGames).
   */
  const switchPlatform = (p: Platform) => {
    if (p === platform) return;
    setPlatform(p);
    setFilters((f) => fitFilters(f, p));
    setInputError(null);
    setInput("");
    setUsername("");
    typed.current = null;
    writeUrl("", p, true);
  };

  const search = (raw: string) => {
    const spelling = raw.trim();
    const u = spelling.toLowerCase();
    if (!USERNAME_RE[platform].test(u)) {
      setInputError(USERNAME_HINT[platform]);
      return;
    }
    setInputError(null);
    setInput(spelling);
    typed.current = { platform, spelling };
    writeUrl(u, platform, u !== username);
    if (u === username) setReloadKey((k) => k + 1);
    else setUsername(u);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    search(input);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
      <header className="mb-6 flex items-center gap-3">
        <Logo className="h-10 w-10 shrink-0 sm:h-11 sm:w-11" />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{APP_NAME}</h1>
          <p className="text-sm text-slate-500">
            Ваші результати проти суперників різного рейтингу й найкращий час для гри · дані Chess.com і Lichess
          </p>
        </div>
      </header>

      <form onSubmit={submit} className="mb-5 flex flex-col gap-2 sm:flex-row">
        <div role="radiogroup" aria-label="Платформа" className="flex shrink-0 rounded-lg bg-slate-100 p-1 sm:self-start">
          {PLATFORMS.map((p) => {
            const active = p === platform;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => switchPlatform(p)}
                className={`flex-1 rounded-md px-3.5 py-1.5 text-sm font-medium transition sm:flex-none ${
                  active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {PLATFORM_NAME[p]}
              </button>
            );
          })}
        </div>
        <div className="flex-1">
          <UsernameInput
            value={input}
            onChange={setInput}
            placeholder={PLACEHOLDER[platform]}
            label={`Нікнейм на ${PLATFORM_NAME[platform]}`}
            recent={recent[platform]}
            recentTitle={`Нещодавні (${PLATFORM_NAME[platform]})`}
            onPick={search}
            onRemove={(nick) => setRecent((r) => removeRecent(r, platform, nick))}
          />
          {inputError && <p className="mt-1.5 text-sm text-rose-600">{inputError}</p>}
        </div>
        <button
          type="submit"
          disabled={state.status === "loading"}
          aria-busy={state.status === "loading"}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 font-medium text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-70 sm:min-w-[9.5rem] sm:self-start"
        >
          {state.status === "loading" ? (
            <>
              <Spinner size="sm" className="text-white" />
              Завантаження...
            </>
          ) : (
            "Показати"
          )}
        </button>
      </form>

      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <Controls filters={filters} platform={platform} onChange={setFilters} />
      </section>

      <main className="space-y-5">
        {state.status === "idle" && (
          <Notice tone="info" title="Введіть нікнейм гравця">
            Статистику можна також відкрити за посиланням виду <code className="rounded bg-slate-100 px-1">?user=нікнейм</code>{" "}
            або <code className="rounded bg-slate-100 px-1">?platform=lichess&amp;user=нікнейм</code>.
          </Notice>
        )}

        {state.status === "loading" && !data && <LoadingPanel progress={state.progress} onStop={stop} />}

        {state.status === "error" && state.kind === "notfound" && (
          <Notice tone="warn" title="Гравця не знайдено">
            Акаунта <b>{username}</b> на {PLATFORM_NAME[platform]} не існує або він закритий. Перевірте написання нікнейма
            й обрану платформу.
          </Notice>
        )}

        {state.status === "error" && state.kind === "api" && (
          <Notice
            tone="error"
            title="Тимчасова помилка API"
            action={
              <button
                onClick={() => setReloadKey((k) => k + 1)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
              >
                Спробувати ще раз
              </button>
            }
          >
            {state.message} Вже завантажені місяці збережені й не запитуватимуться повторно.
          </Notice>
        )}

        {data && stats && games && (
          <div className="relative">
            {refreshing && <RefreshBadge progress={state.progress} onStop={stop} />}
            <div
              aria-busy={refreshing}
              className={`space-y-5 transition-opacity duration-200 ${refreshing ? "pointer-events-none opacity-50" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <ProfileHeader
                  platform={data.platform}
                  username={data.username}
                  fallbackUrl={profileUrl(data.platform, data.username)}
                  profile={profile}
                  subtitle={`${TIME_CLASS_LABEL[filters.timeClass]} · ${PERIOD_TEXT[filters.period]}`}
                />
                <div className="flex flex-col gap-1 sm:items-end">
                  <UpdatedAt at={data.updatedAt} onRefresh={() => setReloadKey((k) => k + 1)} />
                  {data.platform === "chesscom" && filters.period !== "all" && data.archivesTotal > 0 && (
                    <span className="text-xs text-slate-400">
                      Завантажено лише потрібні місяці. Повна історія — «Весь час».
                    </span>
                  )}
                </div>
              </div>

              {data.partial && (
                <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Завантаження зупинено: статистика за {data.archivesTotal} найсвіжішими партіями, а не за весь період.
                  </span>
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="shrink-0 rounded-md border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                  >
                    Завантажити повністю
                  </button>
                </div>
              )}

              {stats.games > 0 && perDay && <Summary stats={stats} perDay={perDay} />}
              {stats.games > 0 && streaks && <StreaksBar streaks={streaks} />}
              <div role="tablist" aria-label="Розріз статистики" className="-mx-4 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0">
                {TABS.map((t) => {
                  const active = t.id === tab;
                  return (
                    <button
                      key={t.id}
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchTab(t.id)}
                      className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition sm:px-4 ${
                        active
                          ? "border-emerald-600 text-slate-900"
                          : "border-transparent text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
              <div role="tabpanel">
                {tab === "time" && isCorrespondence(filters.timeClass) ? (
                  <TimeAndDaysTab games={games} isDaily period={filters.period} />
                ) : stats.games === 0 ? (
                  <Notice tone="info" title="Немає ігор за обраними фільтрами">
                    {data.archivesTotal === 0 && !data.partial && (data.platform === "chesscom" || filters.period === "all")
                      ? "У цього гравця ще немає зіграних партій."
                      : "Спробуйте збільшити період, змінити контроль часу або колір чи вимкнути «Тільки рейтингові»."}
                  </Notice>
                ) : tab === "rating" ? (
                  <RatingTab games={games} />
                ) : tab === "time" ? (
                  <TimeAndDaysTab games={games} isDaily={false} period={filters.period} />
                ) : tab === "finals" ? (
                  <FinalsTab games={games} platform={data.platform} />
                ) : null}
                {/* Вкладка країн лишається змонтованою, щоб завантаження профілів не переривалось при перемиканні вкладок */}
                {stats.games > 0 && (
                  <div hidden={tab !== "country"}>
                    <CountryTab key={`${data.platform}:${username}`} games={games} platform={data.platform} />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
