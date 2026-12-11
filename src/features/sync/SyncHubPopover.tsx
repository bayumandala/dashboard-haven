import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { getSetting } from "../../db/repos/settingsRepo";
import { listSyncSources } from "../../integrations/syncRegistry";
import { toLocalDate, todayLocal } from "../../lib/dates";
import {
  backupErrorMessage,
  chooseBackupDir,
  runBackup,
} from "./backupService";
import { exportAllToJson } from "./exportJson";

export function formatLastBackup(at: string): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return toLocalDate(d) === todayLocal()
    ? `hari ini ${time}`
    : `${toLocalDate(d)} ${time}`;
}

export function SyncHubPopover() {
  const [busy, setBusy] = useState(false);
  const { data: backupDir } = useQuery({
    queryKey: qk.setting("backup.dir"),
    queryFn: () => getSetting("backup.dir"),
  });
  const { data: lastAt } = useQuery({
    queryKey: qk.setting("backup.last_at"),
    queryFn: () => getSetting("backup.last_at"),
  });
  const { data: lastStatus } = useQuery({
    queryKey: qk.setting("backup.last_status"),
    queryFn: () => getSetting("backup.last_status"),
  });

  const sources = listSyncSources();
  const errorMessage = lastStatus?.startsWith("error")
    ? backupErrorMessage(lastStatus.slice("error:".length))
    : null;

  const handlePickFolder = async () => {
    try {
      await chooseBackupDir();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memilih folder");
    }
  };

  const handleBackup = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const outcome = await runBackup("manual");
      if (outcome.status === "ok") {
        toast.success("Snapshot backup tersimpan");
      } else if (outcome.status === "not_configured") {
        toast.error("Folder backup belum dipilih");
      } else {
        toast.error(outcome.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await exportAllToJson();
      if (result === "saved") {
        toast.success("Export JSON tersimpan");
      }
    } catch {
      toast.error("Gagal mengekspor JSON");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="External Sync">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-forest-muted uppercase">
          External Sync
        </h3>
        <ul className="flex flex-col gap-1">
          {sources.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-sand/50 px-3 py-2"
            >
              <span className="text-sm text-forest">{s.label}</span>
              <span className="shrink-0 text-xs text-forest-muted">
                Belum dikonfigurasi · Milestone 2
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-2">
          <Button variant="soft" className="w-full" disabled>
            Sync Semua Sekarang
          </Button>
        </div>
      </section>

      <section aria-label="Data Safety">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-forest-muted uppercase">
          Data Safety
        </h3>
        {backupDir ? (
          <p className="mb-2 break-all text-sm text-forest">{backupDir}</p>
        ) : (
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm text-forest-muted">
              Folder backup belum dipilih
            </p>
            <Button variant="soft" onClick={() => void handlePickFolder()}>
              Pilih folder
            </Button>
          </div>
        )}
        {lastAt && lastStatus === "ok" ? (
          <p className="mb-3 text-xs text-forest-muted">
            Snapshot terakhir: {formatLastBackup(lastAt)} · ok
          </p>
        ) : errorMessage ? (
          <p className="mb-3 text-xs text-danger">{errorMessage}</p>
        ) : (
          <p className="mb-3 text-xs text-forest-muted">
            Belum ada snapshot backup
          </p>
        )}
        <div className="flex gap-2">
          <Button
            variant="primary"
            className="flex-1"
            disabled={busy || !backupDir}
            onClick={() => void handleBackup()}
          >
            Backup Snapshot
          </Button>
          <Button
            variant="soft"
            className="flex-1"
            disabled={busy}
            onClick={() => void handleExport()}
          >
            Export JSON
          </Button>
        </div>
      </section>
    </div>
  );
}
