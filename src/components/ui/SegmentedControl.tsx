import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { cn } from "../../lib/cn";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onValueChange: (value: T) => void;
  "aria-label": string;
  className?: string;
  size?: "xs" | "sm" | "md";
  fullWidth?: boolean;
}

/**
 * Kontrol segmented bergaya Home (TabNav & ProjectsPanel):
 * pill aktif `#1E252E` meluncur elastis dengan kurva `--ease-haven`,
 * hover pill `bg-sage-mist`, patuh `prefers-reduced-motion` dan navigasi panah keyboard.
 */
export function SegmentedControl<T extends string>({
  value,
  options,
  onValueChange,
  "aria-label": ariaLabel,
  className,
  size = "md",
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = options.findIndex((o) => o.value === value);

  const [pill, setPill] = useState<{
    left: number;
    right: number;
    top: number;
    height: number;
  } | null>(null);
  const [pillTransition, setPillTransition] = useState("none");
  const [hoverPill, setHoverPill] = useState<{
    index: number;
    left: number;
    width: number;
    top: number;
    height: number;
  } | null>(null);

  const prevIndexRef = useRef<number | null>(null);
  const trackWidthRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const measurePill = useCallback(
    (animate: boolean) => {
      const track = trackRef.current;
      const el = itemRefs.current[activeIndex];
      if (!track || !el || activeIndex < 0) return;
      const left = el.offsetLeft;
      const right = track.clientWidth - (el.offsetLeft + el.offsetWidth);
      trackWidthRef.current = track.clientWidth;
      const prev = prevIndexRef.current;
      prevIndexRef.current = activeIndex;
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (!animate || reduced || prev === null || prev === activeIndex) {
        setPillTransition("none");
        setPill({ left, right, top: el.offsetTop, height: el.offsetHeight });
        return;
      }
      setPillTransition(
        activeIndex > prev
          ? `right 240ms ${EASE} 0ms, left 260ms ${EASE} 45ms`
          : `left 240ms ${EASE} 0ms, right 260ms ${EASE} 45ms`,
      );
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        setPill({ left, right, top: el.offsetTop, height: el.offsetHeight });
      });
    },
    [activeIndex],
  );

  const measurePillRef = useRef(measurePill);
  useLayoutEffect(() => {
    measurePillRef.current = measurePill;
  }, [measurePill]);

  useLayoutEffect(() => {
    measurePill(true);
  }, [measurePill, activeIndex]);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (track.clientWidth === trackWidthRef.current) return;
      setHoverPill(null);
      measurePillRef.current(false);
    });
    ro.observe(track);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const isNext = e.key === "ArrowRight" || e.key === "ArrowDown";
    const isPrev = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!isNext && !isPrev) return;
    e.preventDefault();
    const next = isNext
      ? (activeIndex + 1) % options.length
      : (activeIndex - 1 + options.length) % options.length;
    onValueChange(options[next].value);
    itemRefs.current[next]?.focus();
  }

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      onMouseLeave={() => setHoverPill(null)}
      className={cn(
        "relative gap-0.5 rounded-full border border-sand bg-cream p-0.5",
        fullWidth
          ? "grid w-full auto-cols-fr grid-flow-col items-center"
          : "inline-flex flex-wrap items-center",
        className,
      )}
    >
      {hoverPill && hoverPill.index !== activeIndex ? (
        <span
          aria-hidden
          className="pointer-events-none absolute z-0 rounded-full bg-sage-mist"
          style={{
            left: hoverPill.left,
            width: hoverPill.width,
            top: hoverPill.top,
            height: hoverPill.height,
          }}
        />
      ) : null}
      {pill ? (
        <span
          aria-hidden
          className="pointer-events-none absolute z-0 rounded-full bg-sage-soft motion-reduce:transition-none"
          style={{
            left: pill.left,
            right: pill.right,
            top: pill.top,
            height: pill.height,
            transition: pillTransition,
          }}
        />
      ) : null}
      {options.map((option, i) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onValueChange(option.value)}
            onMouseEnter={(e) =>
              setHoverPill({
                index: i,
                left: e.currentTarget.offsetLeft,
                width: e.currentTarget.offsetWidth,
                top: e.currentTarget.offsetTop,
                height: e.currentTarget.offsetHeight,
              })
            }
            className={cn(
              "relative z-10 inline-flex items-center justify-center rounded-full bg-transparent transition-colors duration-200",
              fullWidth && "w-full",
              size === "xs"
                ? "min-h-8 lg:min-h-5 px-2 text-[11px] leading-tight"
                : size === "sm"
                  ? "min-h-9 sm:min-h-7 px-3 text-xs"
                  : "min-h-10 sm:min-h-8 px-3 text-sm",
              active
                ? "font-semibold text-forest"
                : "text-forest-muted hover:text-forest",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
