import { Suspense, lazy, type ComponentType } from "react";
import { TABS, type TabId } from "./tabs";
import { TopBar } from "../components/layout/TopBar";
import { useUiStore } from "../stores/uiStore";
import { useCaptureShortcuts } from "../features/tasks/useCaptureShortcuts";
import { useTimerBridge } from "../features/timer/useTimerBridge";
import { useAutoBackup } from "../features/sync/useAutoBackup";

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
  const activeTab = useUiStore((s) => s.activeTab);
  const Active = getTabComponent(activeTab);
  return (
    <>
      <TopBar />
      <main>
        <Suspense fallback={null}>
          <Active key={activeTab} />
        </Suspense>
      </main>
    </>
  );
}
