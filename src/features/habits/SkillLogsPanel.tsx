import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { useToday } from "../../hooks/useToday";
import { useCreateSkillLog, useDeleteSkillLog, useSkillLogs } from "./useHabits";

const inputClass =
  "h-9 w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm text-forest placeholder:text-forest-muted";

export function SkillLogsPanel() {
  const today = useToday();
  const { data: logs, isPending, isError } = useSkillLogs();
  const create = useCreateSkillLog();
  const remove = useDeleteSkillLog();

  const [topic, setTopic] = useState("");
  const [sourceMaterial, setSourceMaterial] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [keyTakeaway, setKeyTakeaway] = useState("");
  const [logDate, setLogDate] = useState(today);

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!topic.trim() || !logDate) {
      toast.error("Topik dan tanggal log wajib diisi");
      return;
    }
    const duration = durationMinutes.trim() === "" ? 0 : Number(durationMinutes);
    if (Number.isNaN(duration) || duration < 0) {
      toast.error("Durasi harus angka valid");
      return;
    }
    try {
      await create.mutateAsync({
        topic: topic.trim(),
        sourceMaterial: sourceMaterial.trim() || null,
        durationMinutes: duration,
        keyTakeaway: keyTakeaway.trim() || null,
        logDate,
      });
      toast.success("Log keterampilan ditambahkan");
      setTopic("");
      setSourceMaterial("");
      setDurationMinutes("");
      setKeyTakeaway("");
    } catch {
      toast.error("Gagal menambah log keterampilan");
    }
  }

  return (
    <Card compact className="flex flex-col gap-4">
      <h2 className="font-display text-sm font-semibold text-forest">
        Log Eksplorasi Keterampilan
      </h2>

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-2" noValidate>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Topik*</span>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className={inputClass}
              placeholder="Topik yang dipelajari"
              aria-required="true"
              aria-label="Topik"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Sumber Materi</span>
            <input
              value={sourceMaterial}
              onChange={(e) => setSourceMaterial(e.target.value)}
              className={inputClass}
              placeholder="Sumber materi"
              aria-label="Sumber Materi"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Durasi (menit)</span>
            <input
              type="number"
              min="0"
              step="1"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className={inputClass}
              placeholder="0"
              aria-label="Durasi (menit)"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Tanggal Log</span>
            <input
              type="date"
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className={inputClass}
              aria-required="true"
              aria-label="Tanggal Log"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-forest">Key Takeaway</span>
          <textarea
            value={keyTakeaway}
            onChange={(e) => setKeyTakeaway(e.target.value)}
            className="w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 py-2 text-sm text-forest placeholder:text-forest-muted"
            placeholder="Hal penting yang didapat"
            rows={2}
            aria-label="Key Takeaway"
          />
        </label>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={create.isPending || !topic.trim()}>
            + Tambah Log
          </Button>
        </div>
      </form>

      <div className="border-t border-sand pt-3">
        {isPending ? (
          <PanelSkeleton shape="list" label="Memuat log keterampilan…"/>
        ) : isError ? (
          <p className="text-sm text-danger">Gagal memuat log keterampilan.</p>
        ) : !logs || logs.length === 0 ? (
          <p className="text-sm text-forest-muted">Belum ada log keterampilan.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-sand">
            {logs.map((log) => (
              <li key={log.id} className="flex items-start gap-2 py-2">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-sm font-medium text-forest" title={log.topic}>
                    {log.topic}
                  </span>
                  <span className="text-xs text-forest-muted">
                    {log.logDate} · {log.durationMinutes} menit
                    {log.sourceMaterial ? ` · ${log.sourceMaterial}` : ""}
                  </span>
                  {log.keyTakeaway ? (
                    <span className="text-sm text-forest">{log.keyTakeaway}</span>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="danger"
                  aria-label={`Hapus: ${log.topic}`}
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(log.id, {
                      onSuccess: () => toast.success("Log keterampilan dihapus"),
                      onError: () => toast.error("Gagal menghapus log keterampilan"),
                    })
                  }
                >
                  Hapus
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

export default SkillLogsPanel;
