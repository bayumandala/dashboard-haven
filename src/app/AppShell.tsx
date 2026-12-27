import { useWorkspace } from "../stores/workspace";
import { useLayoutEffect, useRef, Suspense, lazy, type ComponentType } from "react";
import { TABS, type TabId } from "./tabs";
import { TopBar } from "../components/layout/TopBar";
import { DriftColumn } from "../components/layout/DriftColumn";
import { useUiStore } from "../stores/uiStore";
import { useCaptureShortcuts } from "../features/tasks/useCaptureShortcuts";
import { useTimerBridge } from "../features/timer/useTimerBridge";
import { useAutoBackup } from "../features/sync/useAutoBackup";
import { useExternalSync } from "../features/sync/useExternalSync";
import { useGoogleAutoSync } from "../features/sync/googleSync";
import { useReminderEngine } from "../features/reminders/useReminderEngine";

const cache = new Map<TabId, ComponentType>();

function getTabComponent(id: TabId): ComponentType {
  let comp = cache.get(id);
  if (!comp) {
    const def = TABS.find((t) => t.id === id) ?? TABS[0];
    comp = lazy(def.load) as unknown as ComponentType;
    cache.set(id, comp);
  }
  return comp;
}

export function AppShell() {
  useCaptureShortcuts();
  useTimerBridge();
  useAutoBackup();
  useGoogleAutoSync();
  useExternalSync();
  useReminderEngine();
  const activeTab = useUiStore((s) => s.activeTab);
  const {compact, texture, botanical} = useWorkspace();
  const focus = useUiStore(s => s.activeTab === "home" && s.focusMode);
  const positions = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.density = compact ? "compact" : "comfortable";
    root.dataset.texture = String(texture);
    root.dataset.botanical = String(botanical);
  }, [compact, texture, botanical]);
  useLayoutEffect(() => {
    const header = document.querySelector<HTMLElement>(".haven-header");
    if (!header) return;
    const observer = new ResizeObserver(() => document.documentElement.style.setProperty("--topbar-h", (header.offsetHeight + 12) + "px"));
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const key = activeTab + (focus ? "-focus" : "");
    const nodes = ["html", ".home-center", ".home-left", ".home-extra", ".home-right"];
    const restore = () => nodes.forEach(selector => {
      const node = document.querySelector(selector);
      if (node) node.scrollTop = positions.current.get(key + selector) ?? 0;
    });
    const main = document.getElementById("main-content")!;
    const observer = new MutationObserver(() => {
      if (main.querySelector(".page-loading")) return;
      restore();
      observer.disconnect();
    });
    if (main.querySelector(".page-loading")) observer.observe(main, {childList: true, subtree: true});
    else restore();
    function remember(event: Event) {
      const node = event.target === document ? document.documentElement : event.target;
      if (!(node instanceof Element)) return;
      const selector = nodes.find(s => node.matches(s));
      if (selector) positions.current.set(key + selector, node.scrollTop);
    }
    document.addEventListener("scroll", remember, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("scroll", remember, true);
    };
  }, [activeTab, focus]);
  const Active = getTabComponent(activeTab);
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-cream focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-forest focus:shadow-[var(--shadow-overlay)]"
      >
        Lewati ke konten utama
      </a>
      <TopBar />
      <main id="main-content" className="[overflow-x:clip]">
        <div
          id={`panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
        >
          <Suspense fallback={<div role="status" className="page-loading haven-skeleton m-5 p-6 text-sm text-forest-muted">Memuat tampilan...</div>}>
            {activeTab === "home" || activeTab === "agent" ? (
              <Active key={activeTab} />
            ) : activeTab === "calendar" ? (
              <DriftColumn key={activeTab}>
                <Active />
              </DriftColumn>
            ) : (
              <DriftColumn key={activeTab} className="mx-auto w-full max-w-[1440px] p-4 sm:p-6">
                <Active />
              </DriftColumn>
            )}
          </Suspense>
        </div>
      </main>
    </>
  );
}
