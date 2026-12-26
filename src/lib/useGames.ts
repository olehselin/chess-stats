import { useLayoutEffect, useRef, useState } from "react";
import {
  ApiError,
  isAbort,
  loadGames,
  loadGamesFromCache,
  PlayerNotFoundError,
  type LoadResult,
  type Period,
  type Progress,
} from "./api";

export interface GamesData extends LoadResult {
  username: string;
}

export type LoadState =
  | { status: "idle" }
  /** previous — дані, які вже на екрані (той самий гравець): їх приглушуємо замість того, щоб ховати. */
  | { status: "loading"; progress: Progress | null; previous: GamesData | null }
  | ({ status: "ready" } & GamesData)
  | { status: "error"; kind: "notfound" | "api"; message: string };

function shown(s: LoadState, username: string): GamesData | null {
  if (s.status === "ready") return s.username === username ? s : null;
  if (s.status === "loading") return s.previous?.username === username ? s.previous : null;
  return null;
}

export function useGames(username: string, period: Period, reloadKey: number): LoadState {
  const [state, setState] = useState<LoadState>({ status: "idle" });
  const stateRef = useRef(state);
  stateRef.current = state;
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
      const hit = loadGamesFromCache(username, period);
      if (hit) {
        setState({ status: "ready", username, ...hit });
        return;
      }
    }

    const ctrl = new AbortController();
    const previous = shown(stateRef.current, username);
    setState({ status: "loading", progress: null, previous });

    (async () => {
      try {
        const result = await loadGames(
          username,
          period,
          (progress) => {
            if (!ctrl.signal.aborted) setState({ status: "loading", progress, previous });
          },
          ctrl.signal,
          force,
        );
        if (!ctrl.signal.aborted) setState({ status: "ready", username, ...result });
      } catch (e: unknown) {
        if (ctrl.signal.aborted || isAbort(e)) return;
        if (e instanceof PlayerNotFoundError) {
          setState({ status: "error", kind: "notfound", message: e.message });
        } else {
          const message = e instanceof ApiError ? e.message : "Сталася неочікувана помилка під час завантаження.";
          setState({ status: "error", kind: "api", message });
        }
      } finally {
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
  }, [username, period, reloadKey]);

  return state;
}
