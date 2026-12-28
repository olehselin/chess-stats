import { useEffect, useId, useMemo, useRef, useState } from "react";

/**
 * Поле нікнейма з власним списком нещодавніх ніків (замість datalist).
 * Клавіші: ↓/↑ — вибір, Enter — пошук обраного ніка, Escape — закрити.
 */
export function UsernameInput({
  value,
  onChange,
  placeholder,
  label,
  recent,
  recentTitle,
  onPick,
  onRemove,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
  recent: string[];
  recentTitle: string;
  onPick: (nick: string) => void;
  onRemove: (nick: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    return q ? recent.filter((u) => u.toLowerCase().includes(q)) : recent;
  }, [recent, value]);
  const shown = open && matches.length > 0;

  // Закриття кліком поза полем
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Підсвічування не має виходити за межі відфільтрованого списку
  useEffect(() => {
    if (active >= matches.length) setActive(matches.length - 1);
  }, [matches.length, active]);

  // Новий набір ніків (напр. інша платформа) — закриваємо список
  useEffect(() => {
    setOpen(false);
    setActive(-1);
  }, [recentTitle]);

  const pick = (nick: string) => {
    setOpen(false);
    setActive(-1);
    onPick(nick);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (shown) e.preventDefault();
      setOpen(false);
      setActive(-1);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!matches.length) return;
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(e.key === "ArrowDown" ? 0 : matches.length - 1);
        return;
      }
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + matches.length) % matches.length);
      return;
    }
    if (e.key === "Enter" && shown && active >= 0 && matches[active]) {
      e.preventDefault(); // інакше форма відправить те, що надруковано
      pick(matches[active]);
    } else if (e.key === "Enter") {
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <label htmlFor="user" className="sr-only">
        {label}
      </label>
      <input
        id="user"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-base shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
      />
      {shown && (
        <div className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          <div className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
            {recentTitle}
          </div>
          <ul id={listId} role="listbox" aria-label={recentTitle} className="max-h-72 overflow-y-auto pb-1">
            {matches.map((u, i) => (
              <li
                key={u.toLowerCase()}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // mousedown, щоб поле не втрачало фокус до кліку
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(u)}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-sm ${
                  i === active ? "bg-emerald-50 text-emerald-900" : "text-slate-700"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="text-slate-300" aria-hidden>
                    ↺
                  </span>
                  <span className="truncate">{u}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Видалити ${u} з історії`}
                  title="Видалити з історії"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(u);
                  }}
                  className="shrink-0 rounded px-1.5 text-base leading-none text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
