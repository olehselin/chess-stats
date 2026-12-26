import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  ApiError,
  isAbort,
  PlayerNotFoundError,
  type LoadResult,
  type Period,
  type Platform,
  type Progress,
} from "./core";
import { loadFromCache, loadGames } from "./source";

export interface GamesData extends LoadResult {
  platform: Platform;
  username: string;
}

export type LoadState =
  | { status: "idle" }
  /** previous — дані, які вже на екрані (той самий гравець): їх приглушуємо замість того, щоб ховати. */
  | { status: "loading"; progress: Progress | null; previous: GamesData | null }
  | ({ status: "ready" } & GamesData)
  | { status: "error"; kind: "notfound" | "api"; message: string };

function shown(s: LoadState, platform: Platform, username: string): GamesData | null {
  const d = s.status === "ready" ? s : s.status === "loading" ? s.previous : null;
  return d && d.platform === platform && d.username === username ? d : null;
}

export function useGames(
  platform: Platform,
  username: string,
  period: Period,
  reloadKey: number,
): { state: LoadState; stop: () => void } {
  const [state, setState] = useState<LoadState>({ status: "idle" });
  const stateRef = useRef(state);
  stateRef.current = state;
  const stopRef = useRef<AbortController | null>(null);
  // reloadKey змінюється лише за явним запитом користувача → тоді оновлюємо примусово.
  const lastReload = useRef(reloadKey);

  // Layout-ефект: результат із кешу застосовується до відмальовки, тож не буде ні спінера, ні проміжного кадру.
  useLayoutEffect(() => {
    if (!username) {
      setState({ status: "idle" });
      return;
    }
    const force = lastReload.current !== reloadKey;
    lastReload.current = reloadKey;

    if (!force) {
      const hit = loadFromCache(platform, username, period);
      if (hit) {
        setState({ status: "ready", platform, username, ...hit });
        return;
      }
    }

    const ctrl = new AbortController();
    const stopCtrl = new AbortController();
    stopRef.current = stopCtrl;
    const previous = shown(stateRef.current, platform, username);
    setState({ status: "loading", progress: null, previous });

    (async () => {
      try {
        const result = await loadGames(
          platform,
          username,
          period,
          (progress) => {
            if (!ctrl.signal.aborted) setState({ status: "loading", progress, previous });
          },
          ctrl.signal,
          stopCtrl.signal,
          force,
        );
        if (!ctrl.signal.aborted) setState({ status: "ready", platform, username, ...result });
      } catch (e: unknown) {
        if (ctrl.signal.aborted || isAbort(e)) return;
        if (e instanceof PlayerNotFoundError) {
          setState({ status: "error", kind: "notfound", message: e.message });
        } else {
          const message = e instanceof ApiError ? e.message : "Сталася неочікувана помилка під час завантаження.";
          setState({ status: "error", kind: "api", message });
        }
      } finally {
        if (stopRef.current === stopCtrl) stopRef.current = null;
        // Страховка: якщо цей запит ще актуальний, екран ніколи не лишається в стані завантаження.
        if (!ctrl.signal.aborted) {
          setState((s) =>
            s.status === "loading"
              ? previous
                ? { status: "ready", ...previous }
                : { status: "error", kind: "api", message: "Завантаження перервано. Спробуйте ще раз." }
              : s,
          );
        }
      }
    })();

    return () => ctrl.abort();
  }, [platform, username, period, reloadKey]);

  const stop = useCallback(() => stopRef.current?.abort(), []);
  return { state, stop };
}
