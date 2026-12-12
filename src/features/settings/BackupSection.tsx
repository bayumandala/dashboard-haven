import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { getSetting } from "../../db/repos/settingsRepo";
import {
  backupErrorMessage,
  chooseBackupDir,
  restoreDatabase,
  runBackup,
} from "../sync/backupService";
import { formatLastBackup } from "../sync/SyncHubPopover";

export function BackupSection() {
  const [busy, setBusy] = useState(false);
  const { data: backupDir } = useQuery({
    queryKey: qk.setting("backup.dir"),
    queryFn: () => getSetting("backup.dir"),
  });
  const { data: keepRaw } = useQuery({
    queryKey: qk.setting("backup.keep"),
    queryFn: () => getSetting("backup.keep"),
  });
  const { data: lastAt } = useQuery({
    queryKey: qk.setting("backup.last_at"),
    queryFn: () => getSetting("backup.last_at"),
  });
  const { data: lastStatus } = useQuery({
    queryKey: qk.setting("backup.last_status"),
    queryFn: () => getSetting("backup.last_status"),
  });

  const keep = keepRaw ? Number.parseInt(keepRaw, 10) : 7;
  const retensi = Number.isInteger(keep) && keep > 0 ? keep : 7;
  const hasError = lastStatus?.startsWith("error") ?? false;

  const handlePickFolder = async () => {
    try {
      await chooseBackupDir();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memilih folder");
    }
  };

  const handleRestore = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const picked = await open({
        multiple: false,
        filters: [{ name: "Database SQLite", extensions: ["db"] }],
      });
      if (typeof picked !== "string") {
        return;
      }
      const confirmed = await confirm(
        "Database aktif akan diganti dengan file backup terpilih. Safety backup pra-restore dibuat otomatis. Lanjutkan?",
        { title: "Pulihkan dari Backup (.db)", kind: "warning" },
      );
      if (!confirmed) {
        return;
      }
      await restoreDatabase(picked);
      toast.success(
        "Database berhasil dipulihkan. Aplikasi dimuat ulang…",
      );
      window.location.reload();
    } catch (err) {
      toast.error(backupErrorMessage(String(err)));
    } finally {
      setBusy(false);
    }
  };

  const handleBackupNow = async () => {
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

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-1 text-sm font-medium text-forest">Folder backup</p>
        {backupDir ? (
          <p className="break-all text-sm text-forest-muted">{backupDir}</p>
        ) : (
          <p className="text-sm text-forest-muted">
            Folder backup belum dipilih
          </p>
        )}
      </div>

      <div>
        <Button variant="soft" onClick={() => void handlePickFolder()}>
          Pilih folder…
        </Button>
      </div>

      <p className="text-sm text-forest-muted">
        Retensi: {retensi} snapshot harian terakhir
      </p>

      <div>
        <Button
          variant="primary"
          disabled={busy || !backupDir}
          onClick={() => void handleBackupNow()}
        >
          Backup sekarang
        </Button>
      </div>

      <div>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => void handleRestore()}
        >
          Pulihkan dari Backup (.db)
        </Button>
      </div>

      {lastAt && lastStatus === "ok" ? (
        <p className="text-sm text-forest-muted">
          Snapshot terakhir: {formatLastBackup(lastAt)} · ok
        </p>
      ) : hasError && lastStatus ? (
        <p className="text-sm text-danger">
          {backupErrorMessage(lastStatus.slice("error:".length))}
        </p>
      ) : (
        <p className="text-sm text-forest-muted">Belum ada snapshot backup</p>
      )}
    </div>
  );
}
