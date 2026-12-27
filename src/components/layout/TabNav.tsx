import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Menu } from "lucide-react";
import { TABS, type TabId } from "../../app/tabs";
import { useUiStore } from "../../stores/uiStore";
import { cn } from "../../lib/cn";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/Popover";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function TabNav() {
  const activeTab = useUiStore((s) => s.activeTab);
  const setTab = useUiStore((s) => s.setTab);
  const [mobileOpen, setMobileOpen] = useState(false);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const activeLabel = TABS.find((t) => t.id === activeTab)?.label ?? "Home";
  const activeIndex = TABS.findIndex((t) => t.id === activeTab);

  const [pill, setPill] = useState<{ left: number; right: number } | null>(null);
  const [pillTransition, setPillTransition] = useState("none");
  const [hoverPill, setHoverPill] = useState<{ index: number; left: number; width: number } | null>(null);
  const prevIndexRef = useRef<number | null>(null);
  const trackWidthRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const measurePill = useCallback(
    (animate: boolean) => {
      const track = trackRef.current;
      const el = refs.current[activeIndex];
      if (!track || !el || activeIndex < 0) return;
      const left = el.offsetLeft;
      const right = track.clientWidth - (el.offsetLeft + el.offsetWidth);
      trackWidthRef.current = track.clientWidth;
      const prev = prevIndexRef.current;
      prevIndexRef.current = activeIndex;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (!animate || reduced || prev === null || prev === activeIndex) {
        setPillTransition("none");
        setPill({ left, right });
        return;
      }
      setPillTransition(
        activeIndex > prev
          ? `right 240ms ${EASE} 0ms, left 260ms ${EASE} 45ms`
          : `left 240ms ${EASE} 0ms, right 260ms ${EASE} 45ms`,
      );
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        setPill({ left, right });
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
    const track = trackRef.current;
    const el = refs.current[activeIndex];
    if (track && el && track.scrollWidth > track.clientWidth) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({
        inline: "nearest",
        block: "nearest",
        behavior: reduced ? "auto" : "smooth",
      });
    }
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

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    if (next === null) return;
    e.preventDefault();
    const id: TabId = TABS[next].id;
    setTab(id);
    refs.current[next]?.focus();
  };

  return (
    <>
      <div className="xl:hidden">
        <Popover open={mobileOpen} onOpenChange={setMobileOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Menu navigasi, ${activeLabel}`}
              aria-expanded={mobileOpen}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm font-medium text-forest hover:bg-sage-mist active:bg-sand"
            >
              <Menu size={16} aria-hidden />
              <span>{activeLabel}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="center" className="w-56 p-1.5">
            <nav aria-label="Navigasi utama" className="flex flex-col gap-0.5">
              {TABS.map((tab) => {
                const active = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => {
                      setTab(tab.id);
                      setMobileOpen(false);
                    }}
                    className={cn(
                      "flex min-h-11 items-center justify-between rounded-[var(--radius-control)] px-3 text-left text-sm font-medium transition-colors",
                      active
                        ? "bg-sage-soft text-forest font-semibold"
                        : "text-forest-muted hover:bg-sage-mist active:bg-sand hover:text-forest",
                    )}
                  >
                    <span>{tab.label}</span>
                    {!tab.ready ? (
                      <span className="rounded-full bg-sand px-1.5 py-0.5 text-[10px] leading-none text-forest-muted">
                        Segera
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </PopoverContent>
        </Popover>
      </div>

      <nav aria-label="Navigasi utama" className="hidden xl:block">
        <div
          ref={trackRef}
          role="tablist"
          aria-label="Navigasi utama"
          className="relative flex items-center gap-1"
          onMouseLeave={() => setHoverPill(null)}
        >
          {hoverPill && hoverPill.index !== activeIndex && (
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 z-0 h-8 rounded-[var(--radius-control)] bg-sage-mist"
              style={{ left: hoverPill.left, width: hoverPill.width }}
            />
          )}
          {pill && (
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 z-10 h-8 rounded-full bg-sage-soft motion-reduce:transition-none"
              style={{ left: pill.left, right: pill.right, transition: pillTransition }}
            />
          )}
          {TABS.map((tab, i) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(tab.id)}
                onKeyDown={(e) => onKeyDown(e, i)}
                onMouseEnter={(e) =>
                  setHoverPill({ index: i, left: e.currentTarget.offsetLeft, width: e.currentTarget.offsetWidth })
                }
                className={cn(
                  "relative z-20 inline-flex h-8 items-center rounded-[var(--radius-control)] bg-transparent px-3 text-sm font-medium transition-colors duration-200",
                  active ? "text-forest font-semibold" : "text-forest-muted hover:text-forest",
                )}
              >
                <span>{tab.label}</span>
                {!tab.ready ? (
                  <span className="ml-1.5 rounded-full bg-sand px-1.5 py-0.5 text-[10px] leading-none text-forest-muted">
                    Segera
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
