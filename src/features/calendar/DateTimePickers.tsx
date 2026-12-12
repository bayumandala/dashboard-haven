import { useEffect, useId, useRef, useState } from "react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { Calendar, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { cn } from "../../lib/cn";
import { formatLongId, parseLocalDate, todayLocal } from "../../lib/dates";
import { buildMonthGrid, WEEKDAY_LABELS_ID } from "../../lib/monthGrid";
import type { LocalDate } from "../../types/domain";

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hh = String(Math.floor(i / 2)).padStart(2, "0");
  const mm = i % 2 === 0 ? "00" : "30";
  return `${hh}:${mm}`;
});

function useDismiss(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, onClose]);
  return ref;
}

const triggerClass =
  "flex h-11 sm:h-9 w-full items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-left text-sm text-forest transition-colors hover:bg-sand/30";

export function DatePickerField({
  label,
  value,
  onChange,
  error,
  labelClassName,
}: {
  label: string;
  value: LocalDate;
  onChange: (date: LocalDate) => void;
  error?: string;
  labelClassName?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const d = parseLocalDate(value);
    return { year: d.getFullYear(), month0: d.getMonth() };
  });
  const containerRef = useDismiss(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const d = parseLocalDate(value);
    setView({ year: d.getFullYear(), month0: d.getMonth() });
  }, [open, value]);

  const grid = buildMonthGrid(view.year, view.month0);
  const title = format(new Date(view.year, view.month0, 1), "MMMM yyyy", { locale: idLocale });
  const today = todayLocal();

  function shiftMonth(delta: number) {
    const d = new Date(view.year, view.month0 + delta, 1);
    setView({ year: d.getFullYear(), month0: d.getMonth() });
  }

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <label htmlFor={id} className={cn("text-sm text-forest", labelClassName ?? "font-medium")}>
        {label}
      </label>
      <button
        id={id}
        type="button"
        aria-expanded={open}
        aria-invalid={error ? true : undefined}
        onClick={() => setOpen((v) => !v)}
        className={cn(triggerClass, error && "border-danger")}
      >
        <span className="truncate">{formatLongId(value)}</span>
        <Calendar size={16} className="shrink-0 text-forest-muted" aria-hidden />
      </button>
      {open ? (
        <div className="grow-down absolute right-0 top-full z-30 mt-1 w-64 rounded-[var(--radius-card)] border border-sand bg-cream p-3 shadow-[var(--shadow-overlay)]">
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              onClick={() => shiftMonth(-1)}
              className="flex size-8 items-center justify-center rounded-[var(--radius-day)] hover:bg-sand/60"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <span className="font-display text-sm font-semibold text-forest">{title}</span>
            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => shiftMonth(1)}
              className="flex size-8 items-center justify-center rounded-[var(--radius-day)] hover:bg-sand/60"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-0.5">
            {WEEKDAY_LABELS_ID.map((w) => (
              <div key={w} className="text-center text-xs text-forest-muted">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {grid.map((cell) => {
              const isSelected = cell.date === value;
              const isToday = cell.date === today;
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => {
                    onChange(cell.date);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-[var(--radius-day)] text-xs transition-colors",
                    isSelected && isToday
                      ? "bg-sage font-semibold text-forest"
                      : isSelected
                        ? "bg-sand/80 font-semibold text-forest"
                        : "hover:bg-sand/60 active:bg-sand",
                    !isSelected && isToday && "font-bold text-sage-strong",
                    !cell.inMonth && !isSelected && !isToday && "text-forest-muted",
                  )}
                >
                  {parseLocalDate(cell.date).getDate()}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TimePickerField({
  label,
  value,
  onChange,
  error,
  labelClassName,
}: {
  label: string;
  value: string;
  onChange: (time: string) => void;
  error?: string;
  labelClassName?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const containerRef = useDismiss(open, () => setOpen(false));
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <label htmlFor={id} className={cn("text-sm text-forest", labelClassName ?? "font-medium")}>
        {label}
      </label>
      <button
        id={id}
        type="button"
        aria-expanded={open}
        aria-invalid={error ? true : undefined}
        onClick={() => setOpen((v) => !v)}
        className={cn(triggerClass, error && "border-danger")}
      >
        <span className="tabular-nums">{value}</span>
        <Clock size={16} className="shrink-0 text-forest-muted" aria-hidden />
      </button>
      {open ? (
        <div
          role="listbox"
          aria-label={label}
          className="grow-down absolute right-0 top-full z-30 mt-1 max-h-52 w-32 overflow-y-auto rounded-[var(--radius-card)] border border-sand bg-cream p-1 shadow-[var(--shadow-overlay)]"
        >
          {TIME_OPTIONS.map((t) => {
            const isSelected = t === value;
            return (
              <button
                key={t}
                ref={isSelected ? selectedRef : undefined}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(t);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center rounded-[var(--radius-control)] px-2.5 py-1.5 text-left text-sm tabular-nums transition-colors",
                  isSelected
                    ? "bg-sage font-semibold text-forest"
                    : "text-forest hover:bg-sand/60",
                )}
              >
                {t}
              </button>
            );
          })}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
