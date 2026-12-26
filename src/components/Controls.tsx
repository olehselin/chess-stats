import type { Period, Platform } from "../lib/core";
import type { ColorFilter, Filters, TimeClass } from "../lib/stats";

export interface Option<T> {
  value: T;
  label: string;
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
      <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const PERIODS: Option<Period>[] = [
  { value: "7d", label: "7 днів" },
  { value: "30d", label: "30 днів" },
  { value: "90d", label: "90 днів" },
  { value: "1y", label: "1 рік" },
  { value: "all", label: "Весь час" },
];

export const TIME_CLASS_LABEL: Record<TimeClass, string> = {
  rapid: "Rapid",
  blitz: "Blitz",
  bullet: "Bullet",
  daily: "Daily",
  classical: "Classical",
  correspondence: "Correspondence",
};

const TIME_CLASS_IDS: Record<Platform, TimeClass[]> = {
  chesscom: ["rapid", "blitz", "bullet", "daily"],
  lichess: ["rapid", "blitz", "bullet", "classical", "correspondence"],
};

export function timeClassesFor(platform: Platform): Option<TimeClass>[] {
  return TIME_CLASS_IDS[platform].map((value) => ({ value, label: TIME_CLASS_LABEL[value] }));
}

const COLORS: Option<ColorFilter>[] = [
  { value: "all", label: "Всі" },
  { value: "white", label: "Білі" },
  { value: "black", label: "Чорні" },
];

export function Controls({
  filters,
  platform,
  onChange,
}: {
  filters: Filters;
  platform: Platform;
  onChange: (f: Filters) => void;
}) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...filters, [k]: v });
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <Segmented label="Період" value={filters.period} options={PERIODS} onChange={(v) => set("period", v)} />
      <Segmented
        label="Контроль часу"
        value={filters.timeClass}
        options={timeClassesFor(platform)}
        onChange={(v) => set("timeClass", v)}
      />
      <Segmented label="Колір" value={filters.color} options={COLORS} onChange={(v) => set("color", v)} />
      <label className="flex cursor-pointer select-none items-center gap-2 pb-2 text-sm font-medium text-slate-700">
        <input
          type="checkbox"
          checked={filters.ratedOnly}
          onChange={(e) => set("ratedOnly", e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
        />
        Тільки рейтингові
      </label>
    </div>
  );
}
