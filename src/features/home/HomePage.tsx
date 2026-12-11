import { HomeGrid } from "../../components/layout/HomeGrid";
import { Card } from "../../components/ui/Card";
import { useUiStore } from "../../stores/uiStore";

export function HomePage() {
  const focusMode = useUiStore((s) => s.focusMode);
  return (
    <HomeGrid
      focus={focusMode}
      left={<Card>Kalender</Card>}
      center={<Card>Area Fokus Utama</Card>}
      right={<Card>Hub, Habit & Review</Card>}
    />
  );
}

export default HomePage;
