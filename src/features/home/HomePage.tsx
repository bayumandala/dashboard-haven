import { useState } from "react";
import { Plus } from "lucide-react";
import { HomeGrid } from "../../components/layout/HomeGrid";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import type { CalendarEvent } from "../../types/domain";
import { AgendaList } from "../calendar/AgendaList";
import { EventDetailDialog } from "../calendar/EventDetailDialog";
import { EventDialog } from "../calendar/EventDialog";
import { MiniCalendar } from "../calendar/MiniCalendar";
import { useToday } from "../../hooks/useToday";
import { useUiStore } from "../../stores/uiStore";
import { QuickCaptureBar } from "../tasks/QuickCaptureBar";
import { TodayTasksPanel } from "../tasks/TodayTasksPanel";
import { ProjectsPanel } from "../projects/ProjectsPanel";
import { QuickNotesCard } from "../notes/QuickNotesCard";
import { EmailDigestPanel } from "../email/EmailDigestPanel";
import { ReminderHub } from "../reminders/ReminderHub";
import { HabitTodayCard } from "../habits/HabitTodayCard";
import { QuotaCard } from "../quota/QuotaCard";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { GreetingCard } from "./GreetingCard";

export function HomePage() {
  const focusMode = useUiStore((s) => s.focusMode);
  const selectedDate = useUiStore((s) => s.selectedDate);
  const today = useToday();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [noteEditing, setNoteEditing] = useState(false);
  const [viewingEvent, setViewingEvent] = useState<CalendarEvent | null>(null);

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
          <Card
            compact
            className="flex min-h-0 flex-col gap-3 lg:flex-1"
          >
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
                      className="inline-flex h-11 w-11 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft"
                    >
                      <Plus size={11} aria-hidden />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Tambah agenda</TooltipContent>
                </Tooltip>
              }
            />
            <div className="min-h-0 flex-1 overflow-y-auto [overflow-x:clip]">
              <AgendaList
                selectedDate={selectedDate}
                onOpenExternal={setViewingEvent}
              />
            </div>
          </Card>
          <EventDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            selectedDate={selectedDate}
            event={editingEvent}
          />
          <EventDetailDialog
            event={viewingEvent}
            onOpenChange={(open) => {
              if (!open) setViewingEvent(null);
            }}
            onEdit={openEdit}
          />
        </div>
      }
      center={
        <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
          <h1 className="sr-only">Beranda Haven</h1>
          <QuickCaptureBar />
          <TodayTasksPanel today={today} />
          <EmailDigestPanel today={today} />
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
          <GreetingCard />
          <ReminderHub today={today} />
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <HabitTodayCard today={today} shrunk={noteEditing} />
            <QuickNotesCard onEditingChange={setNoteEditing} />
          </div>
        </div>
      }
    />
  );
}

export default HomePage;
