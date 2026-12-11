import { useState } from "react";
import { Plus } from "lucide-react";
import { HomeGrid } from "../../components/layout/HomeGrid";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import type { CalendarEvent } from "../../types/domain";
import { AgendaList } from "../calendar/AgendaList";
import { EventDialog } from "../calendar/EventDialog";
import { MiniCalendar } from "../calendar/MiniCalendar";
import { useToday } from "../../hooks/useToday";
import { useUiStore } from "../../stores/uiStore";
import { QuickCaptureBar } from "../tasks/QuickCaptureBar";
import { TodayTasksPanel } from "../tasks/TodayTasksPanel";
import { ProjectsPanel } from "../projects/ProjectsPanel";
import { TodayNoteCard } from "../notes/TodayNoteCard";
import { ReminderHub } from "../reminders/ReminderHub";
import { HabitTodayCard } from "../habits/HabitTodayCard";
import { EveningCalibrationCard } from "../review/EveningCalibrationCard";

export function HomePage() {
  const focusMode = useUiStore((s) => s.focusMode);
  const selectedDate = useUiStore((s) => s.selectedDate);
  const today = useToday();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);

  function openAdd(): void {
    setEditingEvent(null);
    setDialogOpen(true);
  }

  function openEdit(event: CalendarEvent): void {
    setEditingEvent(event);
    setDialogOpen(true);
  }

  return (
    <HomeGrid
      focus={focusMode}
      left={
        <div className="flex flex-col gap-4">
          <Card>
            <MiniCalendar today={today} />
          </Card>
          <Card>
            <AgendaList selectedDate={selectedDate} onAdd={openAdd} onEdit={openEdit} />
          </Card>
          <Button type="button" variant="primary" className="w-full" onClick={openAdd}>
            <Plus size={16} aria-hidden />
            + Tambah Event
          </Button>
          <EventDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            selectedDate={selectedDate}
            event={editingEvent}
          />
        </div>
      }
      center={
        <div className="flex flex-col gap-4">
          <QuickCaptureBar />
          <TodayTasksPanel today={today} />
          {/* Slot M2.2: EmailDigestPanel */}
          <ProjectsPanel today={today} />
        </div>
      }
      right={
        <div className="flex flex-col gap-4">
          <TodayNoteCard today={today} />
          <ReminderHub today={today} />
          <HabitTodayCard today={today} />
          <EveningCalibrationCard today={today} />
        </div>
      }
    />
  );
}

export default HomePage;
