import { useEffect, useState } from "react";
import { toast } from "sonner";
import { invalidate } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { nowIso } from "../../lib/dates";
import type { LocalDate } from "../../types/domain";
import { backupErrorMessage, runBackup } from "../sync/backupService";
import {
  useDeferToTomorrow,
  useReturnToBacklog,
  useSoftDeleteTask,
  useTodayReview,
  useUnfinishedForClose,
  useUpsertReview,
} from "./useReview";

export interface CloseDayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: LocalDate;
}

export function CloseDayDialog({ open, onOpenChange, today }: CloseDayDialogProps) {
  const { data: unfinished } = useUnfinishedForClose(today, open);
  const { data: review } = useTodayReview(today);
  const upsert = useUpsertReview(today);
  const defer = useDeferToTomorrow();
  const returnToBacklog = useReturnToBacklog();
  const softDelete = useSoftDeleteTask();
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) setNote(review?.adjustmentNote ?? "");
  }, [open, review?.adjustmentNote]);

  const tasks = unfinished ?? [];
  const n = tasks.length;
  const busy = defer.isPending || returnToBacklog.isPending || softDelete.isPending;

  async function handleCloseDay(): Promise<void> {
    try {
      await upsert.mutateAsync({ adjustmentNote: note, closedAt: nowIso() });
      const res = await runBackup();
      if (res.status === "ok") {
        toast.success("Hari ini sudah tercatat. Snapshot tersimpan.");
      } else if (res.status === "not_configured") {
        toast.success("Hari ditutup. Atur folder backup lewat ikon awan.");
      } else {
        toast.error(backupErrorMessage(res.code));
      }
      invalidate.all();
      onOpenChange(false);
    } catch {
      toast.error("Gagal menutup hari");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Selesaikan hari"
      description="Putuskan sisa tugas hari ini, lalu tulis penyesuaian untuk besok."
    >
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-2" aria-label="Sisa tugas belum selesai">
          <p className="text-sm font-medium text-forest">Sisa {n} tugas perlu keputusan</p>
          {unfinished === undefined ? (
            <p className="text-sm text-forest-muted">Memuat tugas…</p>
          ) : tasks.length === 0 ? (
            <p className="text-sm text-forest-muted">Tidak ada tugas tersisa.</p>
          ) : (
            tasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-sand p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm text-forest">{task.title}</p>
                  {task.projectName ? (
                    <p className="text-xs text-forest-muted">{task.projectName}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="soft"
                    aria-label={`Geser ke Besok: ${task.title}`}
                    disabled={busy}
                    onClick={() => defer.mutate({ id: task.id, today })}
                  >
                    Geser ke Besok
                  </Button>
                  <Button
                    type="button"
                    variant="soft"
                    aria-label={`${task.projectId === null ? "Kembalikan ke Inbox" : "Kembalikan ke Proyek"}: ${task.title}`}
                    disabled={busy}
                    onClick={() => returnToBacklog.mutate(task.id)}
                  >
                    {task.projectId === null ? "Kembalikan ke Inbox" : "Kembalikan ke Proyek"}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    aria-label={`Hapus: ${task.title}`}
                    disabled={busy}
                    onClick={() => softDelete.mutate(task.id)}
                  >
                    Hapus
                  </Button>
                </div>
              </div>
            ))
          )}
        </section>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-forest">
            Catatan penyesuaian untuk besok (1 kalimat)
          </span>
          <textarea style={{minHeight: 128, lineHeight: 1.65}}
            value={note}
            maxLength={280}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan penyesuaian untuk besok (1 kalimat)"
            className="w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 py-2 text-sm text-forest placeholder:text-forest-muted"
          />
        </label>

        <div className="flex justify-end">
          <Button
            type="button"
            variant="primary"
            className="bg-[#646E7A] text-[#F7F5F0] hover:bg-[#646E7A]/90 active:bg-[#646E7A]/80"
            disabled={n > 0 || unfinished === undefined || upsert.isPending}
            onClick={() => void handleCloseDay()}
          >
            Tutup Hari
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
