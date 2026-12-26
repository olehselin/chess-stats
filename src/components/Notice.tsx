import type { Progress } from "../lib/api";
import { Spinner } from "./Spinner";

export function Notice({
  tone,
  title,
  children,
  action,
}: {
  tone: "info" | "warn" | "error";
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const styles = {
    info: "border-slate-200 bg-white",
    warn: "border-amber-200 bg-amber-50",
    error: "border-rose-200 bg-rose-50",
  }[tone];
  const icon = { info: "♟", warn: "⌛", error: "⚠" }[tone];
  return (
    <div className={`flex flex-col items-center gap-2 rounded-xl border px-6 py-10 text-center ${styles}`}>
      <div className="text-3xl" aria-hidden>
        {icon}
      </div>
      <div className="text-base font-semibold">{title}</div>
      {children && <div className="max-w-md text-sm text-slate-600">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ProgressBar({
  progress,
  format = (p) => `Завантажено ${p.loaded} з ${p.total} місяців`,
  pending = "Отримую список архівів…",
  action,
}: {
  progress: Progress | null;
  format?: (p: Progress) => string;
  pending?: string;
  action?: React.ReactNode;
}) {
  const p = progress && progress.total ? (progress.loaded / progress.total) * 100 : 0;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-medium">
          <Spinner size="sm" />
          {progress ? format(progress) : pending}
        </span>
        <span className="flex items-center gap-3">
          {progress && progress.total > 0 && <span className="tabular-nums text-slate-500">{p.toFixed(0)}%</span>}
          {action}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full bg-emerald-500 transition-all duration-300 ${progress ? "" : "w-1/4 animate-pulse"}`}
          style={progress ? { width: `${p}%` } : undefined}
        />
      </div>
    </div>
  );
}

const archivesText = (p: Progress) => `Завантажуємо архіви: ${p.loaded} з ${p.total} ${months(p.total)}`;

function months(n: number) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "місяця";
  return "місяців";
}

/** Перше завантаження гравця: даних на екрані ще немає. */
export function LoadingPanel({ progress }: { progress: Progress | null }) {
  const multi = !!progress && progress.total > 1;
  const pct = multi ? (progress.loaded / progress.total) * 100 : 0;
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
      <Spinner size="lg" />
      <div className="text-sm font-medium text-slate-700" aria-live="polite">
        {progress ? archivesText(progress) : "Перевіряємо профіль..."}
      </div>
      {multi && (
        <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

/** Компактний плаваючий бейдж поверх приглушеного контенту під час довантаження. */
export function RefreshBadge({ progress }: { progress: Progress | null }) {
  const multi = !!progress && progress.total > 1;
  const pct = multi ? (progress.loaded / progress.total) * 100 : 0;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4">
      <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white/95 py-1.5 pl-2.5 pr-4 text-sm shadow-lg backdrop-blur">
        <Spinner size="sm" />
        <div className="flex flex-col">
          <span className="font-medium text-slate-700" aria-live="polite">
            {progress ? `Довантажуємо: ${progress.loaded} з ${progress.total} ${months(progress.total)}` : "Оновлюємо дані..."}
          </span>
          {multi && (
            <span className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-slate-100">
              <span
                className="block h-full rounded-full bg-emerald-500 transition-[width] duration-500 ease-out"
                style={{ width: `${pct}%` }}
              />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
