import { useState } from "react";
import { Plus } from "lucide-react";
import { HomeGrid } from "../../components/layout/HomeGrid";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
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
import { QuickNotesCard } from "../notes/QuickNotesCard";
import { ReminderHub } from "../reminders/ReminderHub";
import { HabitTodayCard } from "../habits/HabitTodayCard";
import { QuotaCard } from "../quota/QuotaCard";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";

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
        <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
          <Card compact className="shrink-0">
            <MiniCalendar today={today} />
          </Card>
          <Card compact className="flex min-h-0 flex-col gap-3">
            <SectionHeader
              className="shrink-0"
              title="Agenda Kedepan"
              right={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={openAdd}
                      aria-label="Tambah agenda"
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft"
                    >
                      <Plus size={11} aria-hidden />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Tambah agenda</TooltipContent>
                </Tooltip>
              }
            />
            <div className="min-h-0 flex-1 overflow-y-auto">
              <AgendaList selectedDate={selectedDate} onEdit={openEdit} />
            </div>
          </Card>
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
          <h1 className="sr-only">Beranda Haven</h1>
          <QuickCaptureBar />
          <TodayTasksPanel today={today} />
          {/* Slot M2.2: EmailDigestPanel */}
        </div>
      }
      extra={
        <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
          <div className="shrink-0"><QuotaCard /></div>
          <ProjectsPanel today={today} />
        </div>
      }
      right={
        <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
          <TodayNoteCard today={today} />
          <ReminderHub today={today} />
          <HabitTodayCard today={today} />
          <QuickNotesCard />
        </div>
      }
    />
  );
}

export default HomePage;
