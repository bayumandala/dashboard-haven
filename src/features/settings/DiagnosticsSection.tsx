import { invoke } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import { openPath } from "@tauri-apps/plugin-opener";
import { FolderOpen } from "lucide-react";
import { qk, queryClient } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import type { DbHealth } from "../../db/client";
import type { AppPaths, RuntimeStatus } from "../../types/ipc";

async function loadHealth(): Promise<DbHealth> {
  const cached = queryClient.getQueryData<DbHealth>(qk.dbHealth);
  if (cached) return cached;
  throw new Error("Data diagnostik belum tersedia");
}

export function DiagnosticsSection() {
  const { data: health } = useQuery({ queryKey: qk.dbHealth, queryFn: loadHealth });
  const { data: runtime } = useQuery({
    queryKey: ["runtime"],
    queryFn: () => invoke<RuntimeStatus>("get_runtime_status"),
  });

  const handleOpenFolder = async () => {
    const paths = await invoke<AppPaths>("get_app_paths");
    await openPath(paths.dataDir);
  };

  if (!health) {
    return <p className="text-sm text-forest-muted">Memuat data diagnostik…</p>;
  }

  const rows: [string, string][] = [
    ["Lokasi DB", health.dbPath],
    ["Versi skema", String(health.schemaVersion)],
    ["journal_mode", health.journalMode],
    ["foreign_keys", String(health.foreignKeys)],
    ["busy_timeout", String(health.busyTimeout)],
    [
      "Shortcut global",
      runtime
        ? runtime.globalShortcutRegistered
          ? "Terdaftar"
          : runtime.globalShortcutError ?? "Gagal didaftarkan"
        : "Memuat…",
    ],
  ];

  return (
    <div>
      <dl className="flex flex-col gap-2">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-start justify-between gap-4 rounded-[var(--radius-control)] bg-sand/50 px-3 py-2"
          >
            <dt className="shrink-0 text-sm text-forest-muted">{label}</dt>
            <dd className="min-w-0 break-all text-right text-sm font-medium text-forest">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <Button variant="soft" onClick={() => void handleOpenFolder()}>
          <FolderOpen size={16} aria-hidden />
          Buka folder data
        </Button>
      </div>
    </div>
  );
}
