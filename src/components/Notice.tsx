import type { Progress } from "../lib/api";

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
        <span className="font-medium">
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
