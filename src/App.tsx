import { HomeGrid } from "./components/layout/HomeGrid";
import { Card } from "./components/ui/Card";

function App() {
  return (
    <HomeGrid
      focus={false}
      left={<Card>Kalender</Card>}
      center={<Card>Area Fokus Utama</Card>}
      right={<Card>Hub, Habit & Review</Card>}
    />
  );
}

export default App;
