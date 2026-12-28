import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { TrashDialog } from "../../components/ui/TrashDialog";
import { useToday } from "../../hooks/useToday";
import { cn } from "../../lib/cn";
import type { Habit } from "../../types/domain";
import { HabitCardsView } from "./HabitCardsView";
import { HabitDetailDialog, type HabitDetailTab } from "./HabitDetailDialog";
import { HabitTodayView } from "./HabitTodayView";
import { HabitWizardDialog } from "./HabitWizardDialog";
import { SkillLogsPanel } from "./SkillLogsPanel";
import {
  useAllHabits,
  useDeletedSkillLogs,
  usePermanentDeleteSkillLog,
  useRestoreSkillLog,
} from "./useHabits";

type HabitsTab = "today" | "habits" | "skills";

export function HabitsPage() {
  const today = useToday();
  const [activeTab, setActiveTab] = useState<HabitsTab>("today");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Semua");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [detailState, setDetailState] = useState<{
    habitId: string;
    tab: HabitDetailTab;
  } | null>(null);

  const { data: allHabits = [] } = useAllHabits();
  const { data: deletedSkillLogs = [] } = useDeletedSkillLogs();
  const restoreSkillLog = useRestoreSkillLog();
  const permanentDeleteSkillLog = usePermanentDeleteSkillLog();

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const h of allHabits) {
      if (h.isActive && h.category) set.add(h.category);
    }
    return ["Semua", ...Array.from(set).sort()];
  }, [allHabits]);

  const selectedHabit = useMemo(
    () => (detailState ? allHabits.find((h) => h.id === detailState.habitId) ?? null : null),
    [allHabits, detailState],
  );

  function openDetail(habit: Habit, tab: HabitDetailTab = "calendar"): void {
    setDetailState({ habitId: habit.id, tab });
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-bold text-forest">Kebiasaan</h1>
        <Button variant="primary" onClick={() => setWizardOpen(true)}>
          <Plus size={15} aria-hidden />
          Habit Baru
        </Button>
      </div>

      {/* Main View Switcher + Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Tampilan Kebiasaan"
          className="inline-flex rounded-[var(--radius-control)] border border-sand bg-sand/40 p-1"
        >
          {(
            [
              ["today", "Hari Ini"],
              ["habits", "Daftar Habit"],
              ["skills", "Log Keterampilan"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={cn(
                "rounded-[var(--radius-control)] px-3 py-1.5 text-xs font-semibold transition-colors",
                activeTab === key
                  ? "bg-paper-raised text-forest shadow-xs"
                  : "text-forest-muted hover:text-forest",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab !== "skills" && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-forest-muted"
                aria-hidden
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari habit…"
                aria-label="Cari habit"
                className="h-8 w-44 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream pl-8 pr-2.5 text-xs text-forest placeholder:text-forest-muted"
              />
            </div>
            {categories.length > 2 && (
              <div className="flex flex-wrap items-center gap-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      categoryFilter === cat
                        ? "border-forest bg-forest text-cream"
                        : "border-sand bg-cream text-forest-muted hover:bg-sand/50",
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tab content */}
      {activeTab === "today" && (
        <HabitTodayView
          today={today}
          search={search}
          categoryFilter={categoryFilter}
          onOpenDetail={openDetail}
          onOpenWizard={() => setWizardOpen(true)}
        />
      )}

      {activeTab === "habits" && (
        <HabitCardsView
          today={today}
          search={search}
          categoryFilter={categoryFilter}
          onOpenDetail={openDetail}
          onOpenWizard={() => setWizardOpen(true)}
        />
      )}

      {activeTab === "skills" && (
        <div className="flex flex-col gap-3">
          <SkillLogsPanel />
          <div className="flex justify-end">
            <TrashDialog
              label="Sampah Log Keterampilan"
              description="Pulihkan log keterampilan yang terhapus atau hapus secara permanen."
              items={deletedSkillLogs.map((log) => ({
                id: log.id,
                title: log.topic,
                meta: `${log.logDate} · ${log.durationMinutes} menit`,
                deletedAt: log.deletedAt,
              }))}
              onRestore={(id) =>
                restoreSkillLog.mutate(id, {
                  onSuccess: () => toast.success("Log keterampilan dipulihkan"),
                  onError: () => toast.error("Gagal memulihkan log keterampilan"),
                })
              }
              onPermanentDelete={(id) =>
                permanentDeleteSkillLog.mutate(id, {
                  onSuccess: () => toast.success("Log keterampilan dihapus permanen"),
                  onError: () => toast.error("Gagal menghapus log keterampilan secara permanen"),
                })
              }
              busy={restoreSkillLog.isPending || permanentDeleteSkillLog.isPending}
            />
          </div>
        </div>
      )}

      <HabitWizardDialog open={wizardOpen} onOpenChange={setWizardOpen} />

      <HabitDetailDialog
        habit={selectedHabit}
        initialTab={detailState?.tab ?? "calendar"}
        today={today}
        onClose={() => setDetailState(null)}
      />
    </div>
  );
}

export default HabitsPage;
