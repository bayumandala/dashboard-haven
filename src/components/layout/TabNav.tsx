import { useRef } from "react";
import { TABS, type TabId } from "../../app/tabs";
import { useUiStore } from "../../stores/uiStore";
import { cn } from "../../lib/cn";

export function TabNav() {
  const activeTab = useUiStore((s) => s.activeTab);
  const setTab = useUiStore((s) => s.setTab);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const next = (index + dir + TABS.length) % TABS.length;
    const id: TabId = TABS[next].id;
    setTab(id);
    refs.current[next]?.focus();
  };

  return (
    <nav role="tablist" aria-label="Navigasi utama" className="flex items-center gap-1">
      {TABS.map((tab, i) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => setTab(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "inline-flex h-8 items-center rounded-full px-3 text-sm font-medium",
              active ? "bg-sage text-forest" : "text-forest-muted hover:bg-sand/60",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
