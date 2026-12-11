import { useRef, useState } from "react";
import { Menu } from "lucide-react";
import { TABS, type TabId } from "../../app/tabs";
import { useUiStore } from "../../stores/uiStore";
import { cn } from "../../lib/cn";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/Popover";

export function TabNav() {
  const activeTab = useUiStore((s) => s.activeTab);
  const setTab = useUiStore((s) => s.setTab);
  const [mobileOpen, setMobileOpen] = useState(false);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeLabel = TABS.find((t) => t.id === activeTab)?.label ?? "Home";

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
      <div className="lg:hidden">
        <Popover open={mobileOpen} onOpenChange={setMobileOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Menu navigasi, ${activeLabel}`}
              aria-expanded={mobileOpen}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm font-medium text-forest hover:bg-sand/60 active:bg-sand"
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
                        ? "bg-[#1E252E] text-[#F7F5F0]"
                        : "text-forest-muted hover:bg-sand/60 active:bg-sand hover:text-forest",
                    )}
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </PopoverContent>
        </Popover>
      </div>

      <nav aria-label="Navigasi utama" className="hidden lg:block">
        <div role="tablist" aria-label="Navigasi utama" className="flex items-center gap-1">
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
                title={tab.label}
                onClick={() => setTab(tab.id)}
                onKeyDown={(e) => onKeyDown(e, i)}
                className={cn(
                  "inline-flex h-8 items-center rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#1E252E] text-[#F7F5F0]"
                    : "text-forest-muted hover:bg-sand/60 active:bg-sand hover:text-forest",
                )}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
