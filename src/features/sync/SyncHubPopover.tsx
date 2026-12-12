import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { getSetting } from "../../db/repos/settingsRepo";
import { listSyncSources, syncAllSources } from "../../integrations/syncRegistry";
import type { SyncSourceStatus } from "../../types/integrations";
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

function sourceStatusText(status: SyncSourceStatus): string {
  switch (status.state) {
    case "not_configured":
      return "Belum dikonfigurasi";
    case "offline":
      return "Offline";
    case "error":
      return status.lastError
        ? status.lastError.slice(0, 120)
        : "Error sinkronisasi";
    case "ok":
      return status.lastSyncedAt
        ? `Tersinkron ${formatLastBackup(status.lastSyncedAt)}`
        : "Belum tersinkron";
  }
}

export function SyncHubPopover() {
  const [busy, setBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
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
  const { data: sourceStatuses } = useQuery({
    queryKey: qk.syncSources,
    queryFn: () => Promise.all(listSyncSources().map((s) => s.getStatus())),
  });

  const sources: SyncSourceStatus[] =
    sourceStatuses ??
    listSyncSources().map((s) => ({
      id: s.id,
      label: s.label,
      state: "not_configured" as const,
      lastSyncedAt: null,
      lastError: null,
    }));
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

  const handleSyncAll = async () => {
    if (syncBusy) return;
    setSyncBusy(true);
    try {
      const results = await syncAllSources();
      const okCount = results.filter((r) => r.state === "ok").length;
      const failed = results.filter(
        (r) => r.state === "error" || r.state === "offline",
      );
      if (results.length === 0) {
        toast.error("Belum ada sumber kalender yang dikonfigurasi");
      } else if (failed.length === 0) {
        toast.success(`Sinkronisasi selesai: ${okCount} sumber berhasil`);
      } else if (okCount > 0) {
        toast.warning(
          `Sinkronisasi selesai sebagian: ${okCount} berhasil, ${failed.length} gagal`,
        );
      } else {
        toast.error(failed[0]?.lastError ?? "Sinkronisasi gagal");
      }
    } catch {
      toast.error("Sinkronisasi gagal");
    } finally {
      setSyncBusy(false);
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
        <h3 className="mb-2 font-display text-sm font-semibold text-forest">
          External Sync
        </h3>
        <ul className="flex flex-col gap-1">
          {sources.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-sand/50 px-3 py-2"
            >
              <span className="text-sm text-forest">{s.label}</span>
              <span
                className={
                  s.state === "error"
                    ? "min-w-0 text-right text-xs text-danger"
                    : "shrink-0 text-right text-xs text-forest-muted"
                }
              >
                {sourceStatusText(s)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-2">
          <Button
            variant="soft"
            className="w-full"
            disabled={syncBusy}
            onClick={() => void handleSyncAll()}
          >
            {syncBusy ? "Menyinkronkan..." : "Sync Semua Sekarang"}
          </Button>
        </div>
      </section>

      <section aria-label="Data Safety">
        <h3 className="mb-2 font-display text-sm font-semibold text-forest">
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
