import { Suspense, lazy, type ComponentType } from "react";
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
          <Suspense fallback={<div role="status" className="p-6 text-sm text-forest-muted">Memuat tampilan...</div>}>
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
