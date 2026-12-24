import { useState } from "react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { formatLastBackup } from "./backupService";
import { connectGoogle, disconnectGoogle, runGoogleSync, useGoogleProgress, useGoogleStatus } from "./googleSync";

export function GoogleSyncSection() {
  const { data: status, error } = useGoogleStatus();
  const { data: progress } = useGoogleProgress();
  const [authBusy, setAuthBusy] = useState(false);
  const [copyLocal, setCopyLocal] = useState(false);
  const [selected, setSelected] = useState("");
  if (!status && !error) return null;

  const conflict = progress?.result?.kind === "conflict" ? progress.result : null;
  const choice = conflict?.heads.some((head) => head.id === selected) ? selected : null;
  const lastSynced = progress?.lastSyncedAt ?? status?.lastSyncedAt;
  const reconnect = status?.active && (!status.email || progress?.error?.startsWith("Sesi Google"));
  const disabled = authBusy || progress?.running;

  const handleAuth = async (connect: boolean) => {
    setAuthBusy(true);
    try {
      if (connect) await connectGoogle(!status?.active && copyLocal);
      else await disconnectGoogle();
    } catch (error) {
      toast.error(String(error));
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-2" aria-label="Google Drive">
      <h3 className="font-display text-sm font-semibold text-forest">Google Drive</h3>
      {status?.email && <p className="break-all text-sm text-forest">{status.email}</p>}
      {error && <p className="text-xs text-danger">{String(error)}</p>}
      {status && !status.configured && (
        <div className="text-xs text-forest-muted">
          <p>{status.configError ?? "Kredensial Google desktop belum tersedia. Haven bisa dipakai secara lokal."}</p>
          <p className="mt-1 break-all">{status.configPath}</p>
        </div>
      )}
      {status?.configured && !status.active && (
        <label className="flex items-start gap-2 text-xs text-forest-muted">
          <input type="checkbox" checked={copyLocal} disabled={disabled}
            onChange={(event) => setCopyLocal(event.target.checked)} />
          Salin data lokal saat membuat profil Google baru di perangkat ini
        </label>
      )}
      {lastSynced && <p className="text-xs text-forest-muted">Terakhir sinkron {formatLastBackup(lastSynced)}</p>}
      {progress?.error && <p role="status" className="text-xs text-danger">{progress.error}</p>}
      {conflict && (
        <div className="flex flex-col gap-2 rounded-[var(--radius-control)] bg-sand/50 p-2">
          <p role="status" className="text-xs text-forest">
            {conflict.heads.length === 0
              ? "Snapshot Haven di Drive sudah tidak tersedia. Unggah data perangkat untuk melanjutkan."
              : "Ada versi berbeda di perangkat dan Drive. Pilih data yang ingin dipakai."}
          </p>
          {conflict.heads.length > 0 && (
            <label className="flex flex-col gap-1 text-xs text-forest-muted">
              Versi Google Drive
              <select value={choice ?? ""} disabled={disabled} onChange={(event) => setSelected(event.target.value)}
                className="rounded-[var(--radius-control)] border border-sand bg-cream p-1 text-forest">
                <option value="">Pilih versi</option>
                {conflict.heads.map((head, index) => (
                  <option value={head.id} key={head.id}>{formatLastBackup(head.createdTime)} · versi {index + 1}</option>
                ))}
              </select>
            </label>
          )}
          <Button variant="soft" disabled={disabled || !choice} onClick={() => {
            if (choice) void runGoogleSync({ conflict, id: choice });
          }}>
            Pakai versi Drive
          </Button>
          <Button variant="soft" disabled={disabled} onClick={() => void runGoogleSync({ conflict })}>
            Pakai versi perangkat
          </Button>
        </div>
      )}
      {status?.configured && (!status.active || reconnect) && (
        <Button variant="soft" disabled={disabled} onClick={() => void handleAuth(true)}>
          {authBusy ? "Menunggu login Google…" : reconnect ? "Hubungkan kembali Google" : "Masuk dengan Google"}
        </Button>
      )}
      {status?.active && (
        <div className="flex flex-wrap gap-2">
          {status.configured && !reconnect && (
            <Button variant="soft" disabled={disabled} onClick={() => void runGoogleSync()}>
              {progress?.running ? "Menyinkronkan…" : "Sinkronkan sekarang"}
            </Button>
          )}
          <Button variant="soft" disabled={disabled} onClick={() => void handleAuth(false)}>
            Keluar ke profil lokal
          </Button>
        </div>
      )}
    </section>
  );
}
