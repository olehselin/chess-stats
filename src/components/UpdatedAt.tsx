import { useEffect, useState } from "react";

const timeFmt = new Intl.DateTimeFormat("uk", { hour: "2-digit", minute: "2-digit" });
const dateTimeFmt = new Intl.DateTimeFormat("uk", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

function relative(ms: number) {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "щойно";
  if (min < 60) return `${min} хв тому`;
  const h = Math.floor(min / 60);
  return `${h} год тому`;
}

function absolute(ts: number) {
  const d = new Date(ts);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? `сьогодні о ${timeFmt.format(d)}` : dateTimeFmt.format(d);
}

/** «Дані оновлено …» з відносним часом, що оновлюється щохвилини, і кнопкою примусового оновлення. */
export function UpdatedAt({ at, onRefresh }: { at: number; onRefresh: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [at]);

  return (
    <div className="flex items-center gap-2 text-xs text-slate-500">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
      <time dateTime={new Date(at).toISOString()} title={dateTimeFmt.format(new Date(at))}>
        Дані оновлено {absolute(at)} · {relative(now - at)}
      </time>
      <button
        type="button"
        onClick={onRefresh}
        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        title="Перезавантажити свіжі партії з Chess.com"
      >
        ↻ Оновити
      </button>
    </div>
  );
}
