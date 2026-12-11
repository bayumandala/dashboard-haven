import { HomeGrid } from "../../components/layout/HomeGrid";
import { Card } from "../../components/ui/Card";
import { MiniCalendar } from "../calendar/MiniCalendar";
import { useToday } from "../../hooks/useToday";
import { useUiStore } from "../../stores/uiStore";

export function HomePage() {
  const focusMode = useUiStore((s) => s.focusMode);
  const today = useToday();
  return (
    <HomeGrid
      focus={focusMode}
      left={
        <Card>
          <MiniCalendar today={today} />
        </Card>
      }
      center={<Card>Area Fokus Utama</Card>}
      right={<Card>Hub, Habit & Review</Card>}
    />
  );
}

export default HomePage;
