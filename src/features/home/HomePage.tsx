import { panels, useWorkspace, type Panel } from "../../stores/workspace";
import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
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
  const { order, hidden, collapsed } = useWorkspace();
  const extra = useUiStore(s => s.extraPanel);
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

  const content: Record<Panel, ReactNode> = {
    calendar: <Card compact className="shrink-0"><MiniCalendar today={today} /></Card>,
    agenda: (<Card
            compact
            className="flex min-h-0 flex-col gap-3 lg:flex-1"
          >
            <SectionHeader
              className="shrink-0"
              title="Agenda mendatang"
              right={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={openAdd}
                      aria-label="Tambah agenda"
                      className="inline-flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft"
                    >
                      <Plus size={16} aria-hidden />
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
          </Card>),
    tasks: <TodayTasksPanel today={today} />,
    email: <EmailDigestPanel today={today} />,
    quota: <QuotaCard />,
    projects: <ProjectsPanel today={today} />,
    greeting: <GreetingCard />,
    reminders: <ReminderHub today={today} />,
    habits: <HabitTodayCard today={today} shrunk={noteEditing} />,
    notes: <QuickNotesCard onEditingChange={setNoteEditing} />,
  };
  function column(index: number) {
    const ids: Panel[] = focusMode && index === 1 ? ["tasks"] :
      order[index].filter(id => !hidden.includes(id) && !(focusMode && id === "tasks"));
    if (!ids.length && index !== 1) return null;
    return <div className="haven-stack">
      {index === 1 && <>
        <h1 className="sr-only">Beranda Haven</h1>
        <QuickCaptureBar />
        {!focusMode && order[2].some(id => !hidden.includes(id)) &&
          <button className="extra-toggle" aria-expanded={extra} onClick={() => useUiStore.setState({extraPanel: !extra})}>
            {extra ? "Tutup panel tambahan" : "Buka panel tambahan"}
          </button>}
      </>}
      {ids.map(id => {
        const folded = !focusMode && collapsed.includes(id);
        return <div key={id} data-panel={id} data-folded={folded}>
          {!focusMode && <button type="button" className="panel-fold" aria-expanded={!folded}
            aria-label={(folded ? "Buka " : "Lipat ") + panels[id]}
            onClick={() => useWorkspace.setState({collapsed: folded ? collapsed.filter(item => item !== id) : [...collapsed,id]})}>
            {folded ? <>{panels[id]}<ChevronDown size={15}/></> : <ChevronUp size={14}/>}
          </button>}
          {content[id]}
        </div>;
      })}
    </div>;
  }
  return <>
    <HomeGrid focus={focusMode} expanded={extra} left={column(0)} center={column(1)} extra={column(2)} right={column(3)} />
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

  </>;
}
export default HomePage;
