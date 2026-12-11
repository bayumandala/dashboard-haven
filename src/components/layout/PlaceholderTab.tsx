import { EmptyState } from "../ui/EmptyState";
import { TABS } from "../../app/tabs";
import { useUiStore } from "../../stores/uiStore";

export function PlaceholderTab() {
  const activeTab = useUiStore((s) => s.activeTab);
  const title = TABS.find((t) => t.id === activeTab)?.label ?? activeTab;
  return <EmptyState title={title} headingAs="h1" description="Tab ini dibangun di Milestone 3" />;
}

export default PlaceholderTab;
