import { invoke } from "@tauri-apps/api/core";
import { Sprout } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { initDb, type DbHealth } from "../db/client";
import type { AppPaths } from "../types/ipc";
import { qk, queryClient } from "./queryClient";

type GateState = "loading" | "error" | "ready";

function errorText(err: unknown): string {
  if (err instanceof Error) return err.stack ?? `${err.name}: ${err.message}`;
  return String(err);
}

export function DbGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>("loading");
  const [errorDetail, setErrorDetail] = useState<string>("");
  const [dbPath, setDbPath] = useState<string>("");
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    void (async () => {
      try {
        const health: DbHealth = await initDb();
        queryClient.setQueryData(qk.dbHealth, health);
        setState("ready");
      } catch (err) {
        let path = err instanceof Error && "dbPath" in err ? String(err.dbPath) : "";
        if (!path) {
          try {
            const paths = await invoke<AppPaths>("get_app_paths");
            path = paths.dbPath;
          } catch {
            path = "";
          }
        }
        setDbPath(path);
        setErrorDetail(
          [path ? `dbPath: ${path}` : "", errorText(err)].filter(Boolean).join("\n"),
        );
        setState("error");
      }
    })();
  }, []);

  if (state === "ready") return <>{children}</>;

  if (state === "loading") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex h-full flex-col items-center justify-center gap-3 bg-cream p-6 text-center"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sage">
          <Sprout size={24} className="text-forest" aria-hidden />
        </span>
        <p className="font-display text-lg font-semibold text-forest">Haven</p>
        <p className="text-sm text-forest-muted">Menyiapkan data…</p>
      </div>
    );
  }

  return (
    <div role="alert" className="flex h-full items-center justify-center bg-cream p-6">
      <Card className="w-full max-w-[var(--width-gate)]">
        <h1 className="font-display text-lg font-semibold text-forest">
          Data lokal tidak dapat dibuka
        </h1>
        <p className="mt-2 text-sm text-forest-muted">
          Haven gagal menginisialisasi database. Salin detail berikut untuk dilaporkan.
        </p>
        {dbPath ? (
          <p className="mt-3 break-all rounded-[var(--radius-control)] bg-sand/60 p-3 text-sm text-forest">
            {dbPath}
          </p>
        ) : null}
        <pre className="mt-3 max-h-[var(--height-error-box)] overflow-auto whitespace-pre-wrap break-all rounded-[var(--radius-control)] bg-sand/60 p-3 text-xs text-forest">
          {errorDetail}
        </pre>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="soft"
            onClick={() => {
              void navigator.clipboard?.writeText(errorDetail).catch(() => undefined);
            }}
          >
            Salin detail
          </Button>
          <Button variant="primary" onClick={() => window.location.reload()}>
            Coba lagi
          </Button>
        </div>
      </Card>
    </div>
  );
}
