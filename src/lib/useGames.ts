import { useEffect, useState } from "react";
import { ApiError, loadGames, PlayerNotFoundError, type Game, type Period, type Progress } from "./api";

export type LoadState =
  | { status: "idle" }
  | { status: "loading"; progress: Progress | null }
  | { status: "ready"; games: Game[]; archivesTotal: number }
  | { status: "error"; kind: "notfound" | "api"; message: string };

export function useGames(username: string, period: Period, reloadKey: number): LoadState {
  const [state, setState] = useState<LoadState>({ status: "idle" });

  useEffect(() => {
    if (!username) {
      setState({ status: "idle" });
      return;
    }
    const ctrl = new AbortController();
    setState({ status: "loading", progress: null });

    loadGames(
      username,
      period,
      (progress) => {
        if (!ctrl.signal.aborted) setState({ status: "loading", progress });
      },
      ctrl.signal,
    )
      .then(({ games, archivesTotal }) => {
        if (!ctrl.signal.aborted) setState({ status: "ready", games, archivesTotal });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        if (e instanceof PlayerNotFoundError) {
          setState({ status: "error", kind: "notfound", message: e.message });
        } else {
          const message =
            e instanceof ApiError ? e.message : "Сталася неочікувана помилка під час завантаження.";
          setState({ status: "error", kind: "api", message });
        }
      });

    return () => ctrl.abort();
  }, [username, period, reloadKey]);

  return state;
}
