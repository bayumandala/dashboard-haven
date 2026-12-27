import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useQuery } from "@tanstack/react-query";
import { getDb } from "../../db/client";
import { localDayBoundsUtc } from "../../lib/dates";
import { useHabitsToday } from "../habits/useHabits";
import { useAgenda } from "../calendar/useEvents";
import { useMinute } from "../../hooks/useMinute";
import { useUiStore } from "../../stores/uiStore";
import { useTimerStore } from "../../stores/timerStore";
import { TimerPill } from "../timer/TimerPill";
import { TaskRow } from "./TaskRow";
import { useMemo, useState } from "react";
import type { ID, LocalDate, TaskWithProject } from "../../types/domain";
import { Card } from "../../components/ui/Card";
import { InboxTasks } from "./InboxTasks";
import { MitList } from "./MitList";
import { SupportingTasks } from "./SupportingTasks";
import { TaskDetailDialog } from "./TaskDetailDialog";
import { TaskDialog } from "./TaskDialog";
import { useTodayTasks } from "./useTasks";

export interface TodayTasksPanelProps {
  today: LocalDate;
}

export function TodayTasksPanel({ today }: TodayTasksPanelProps) {
  const now = useMinute();
  const {data: agenda} = useAgenda(today);
  const { focusMode, deep, setFocus, setTab } = useUiStore();
  const evening = new Date(now).getHours() >= 17;
  const { data: habits } = useHabitsToday(today);
  const timerStatus = useTimerStore(s => s.status);
  const { data: minutes } = useQuery({
    queryKey: ["daily-focus", today, timerStatus],
    enabled: evening && !focusMode,
    refetchInterval: 60000,
    queryFn: async () => {
      const db = await getDb();
      const {startUtc, endUtc} = localDayBoundsUtc(today);
      const rows = await db.select<{minutes:number}[]>(
        "SELECT COALESCE(SUM(actual_minutes), 0) AS minutes FROM focus_sessions WHERE deleted_at IS NULL AND started_at >= $1 AND started_at < $2",
        [startUtc, endUtc]);
      return rows[0]?.minutes ?? 0;
    },
  });
  const [initialMit, setInitialMit] = useState(false);
  const [picked, setPicked] = useState("");
  const timerTask = useTimerStore(s => s.status === "idle" ? null : s.taskId);
  const { data, isPending, isError, refetch } = useTodayTasks(today);
  const [editingTask, setEditingTask] = useState<TaskWithProject | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewingTaskId, setViewingTaskId] = useState<ID | null>(null);

  const viewingTask = useMemo(() => {
    if (!viewingTaskId || !data) return null;
    return (
      data.mits.find((t) => t.id === viewingTaskId) ??
      data.supporting.find((t) => t.id === viewingTaskId) ??
      data.inbox.find((t) => t.id === viewingTaskId) ??
      null
    );
  }, [viewingTaskId, data]);

  function openCreate(): void {
    setInitialMit(false);
    setEditingTask(null);
    setDialogOpen(true);
  }

  function openEdit(task: TaskWithProject): void {
    setInitialMit(false);
    setEditingTask(task);
    setDialogOpen(true);
  }

  function openDetail(task: TaskWithProject): void {
    setViewingTaskId(task.id);
  }

  function handleDialogOpenChange(open: boolean): void {
    setDialogOpen(open);
    if (!open) setEditingTask(null);
  }

  if (isPending) {
    return <PanelSkeleton label="Memuat tugas hari ini…"/>;
  }
  if (isError || !data) {
    return <p className="text-sm text-danger">Gagal memuat tugas hari ini. <button className="underline" onClick={() => void refetch()}>Coba lagi</button></p>;
  }

  const list = [...data.mits, ...data.supporting];
  const remaining = list.filter(t => !t.isDone);
  const active = remaining.find(t => t.id === (timerTask ?? picked)) ?? (timerTask ? undefined : remaining[0]);
  const next = agenda?.get(today)
    ?.filter(event => event.responseStatus !== "declined" && !event.isAllDay && Date.parse(event.startTime) > now)
    .sort((a,b) => Date.parse(a.startTime) - Date.parse(b.startTime))[0];
  const overdue = remaining.filter(t => t.dueDate && t.dueDate < today).length;
  const due = remaining.filter(t => t.dueDate === today).length;
  const isCurrentMit = editingTask
    ? data.mits.some((t) => t.id === editingTask.id)
    : false;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-forest-muted">
        {deep ? <button onClick={() => setFocus("focus")}>Kembali ke daftar</button> :
          <button className="text-left hover:underline" onClick={() => setTab(evening ? "review" : "tasks")}>
            {evening ? "Ringkasan malam" : new Date(now).getHours() < 12 ? "Rencana pagi" : "Ringkasan hari ini"} · {list.length - remaining.length} selesai · {remaining.length} tersisa
          </button>}
        <button className="rounded-lg bg-sage-mist px-3 py-2 font-semibold text-forest" onClick={() => setFocus(deep ? "normal" : "deep")}>{deep ? "Keluar fokus" : "Fokus mendalam"}</button>
      </div>
      {!focusMode && <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums text-forest-muted">
        {evening ? <>
          {minutes !== undefined && <span>{minutes} menit fokus tercatat</span>}
          {!!habits?.length && <span>{habits.filter(h => h.completedToday).length}/{habits.length} kebiasaan</span>}
          <button onClick={() => setTab("review")} className="text-sage-strong underline">Catat refleksi</button>
        </> : <>
          <span>{due} jatuh tempo hari ini</span>
          {overdue > 0 && <span className="font-semibold text-danger">{overdue} terlambat</span>}
          {next && <button onClick={() => { useUiStore.getState().setSelectedDate(today); setTab("calendar"); }}
            className="max-w-full truncate text-left hover:underline" title={next.title}>
            Berikutnya · {new Date(next.startTime).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})} · {next.title}
          </button>}
        </>}
      </div>}
      {deep ? <Card className="flex flex-col gap-6 py-10">
        <h2 className="text-center text-lg">{active ? "Fokus saat ini" : timerTask ? "Timer tugas aktif" : "Tidak ada tugas tersisa"}</h2>
        {active && <TaskRow key={active.id} task={active} variant="mit" today={today} onEdit={openEdit} onSelect={openDetail}/>}
        <TimerPill expanded task={active}/>
        {!timerTask && remaining.length > 1 && <div className="flex flex-col gap-1 border-t border-sand pt-4">
          <h3 className="text-sm">Berikutnya</h3>
          {remaining.filter(t => t !== active).map(t => <button className="rounded-lg p-2 text-left hover:bg-sage-mist" key={t.id} onClick={() => setPicked(t.id)}>{t.title}</button>)}
        </div>}
      </Card> : <>
      <Card className="priority-paper flex flex-col gap-3">
        <MitList onAdd={() => { openCreate(); setInitialMit(true); }} tasks={data.mits} today={today} onEdit={openEdit} onSelect={openDetail} />
        <SupportingTasks
          tasks={data.supporting}
          today={today}
          onAdd={openCreate}
          onEdit={openEdit}
          onSelect={openDetail}
        />
      </Card>
      {!focusMode && <InboxTasks tasks={data.inbox} today={today} onEdit={openEdit} onSelect={openDetail} />}
      </>}
      <TaskDetailDialog
        task={viewingTask}
        today={today}
        onOpenChange={(open) => {
          if (!open) setViewingTaskId(null);
        }}
        onEdit={openEdit}
      />
      <TaskDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        task={editingTask}
        today={today}
        mitCount={data.mits.length}
        initialMit={initialMit}
        isCurrentMit={isCurrentMit}
      />
    </div>
  );
}
