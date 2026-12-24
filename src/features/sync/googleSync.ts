import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import { invalidate, queryClient } from "../../app/queryClient";

interface GoogleStatus {
  configured: boolean;
  active: boolean;
  email: string | null;
  configPath: string;
  configError: string | null;
  lastSyncedAt: string | null;
}

interface Revision {
  id: string;
  createdTime: string;
}

type SyncResult =
  | { kind: "localOnly" }
  | { kind: "synced"; at: string; applied: boolean }
  | { kind: "conflict"; heads: Revision[]; localDigest: string };

interface SyncProgress {
  running: boolean;
  result?: SyncResult;
  error?: string;
  lastSyncedAt?: string;
}

const available = navigator.userAgent.includes("Windows");
const statusKey = ["google-sync", "account"] as const;
const progressKey = ["google-sync", "progress"] as const;

export function useGoogleStatus() {
  return useQuery({
    queryKey: statusKey,
    queryFn: () => invoke<GoogleStatus>("google_sync_status"),
    enabled: available,
  });
}

export function useGoogleProgress() {
  return useQuery<SyncProgress>({ queryKey: progressKey, enabled: false });
}

export async function runGoogleSync(choice?: { conflict: Extract<SyncResult, { kind: "conflict" }>; id?: string }) {
  const previous = queryClient.getQueryData<SyncProgress>(progressKey);
  if (previous?.running) return;
  queryClient.setQueryData<SyncProgress>(progressKey, { ...previous, running: true, error: undefined });
  try {
    const heads = choice?.conflict.heads.map((head) => head.id);
    const decision = choice && (choice.id
      ? { kind: "useRemote", heads, id: choice.id }
      : { kind: "keepLocal", heads });
    const result = await invoke<SyncResult>("google_sync_now", {
      decision: decision ?? null,
      expectedLocal: choice?.conflict.localDigest ?? null,
    });
    queryClient.setQueryData<SyncProgress>(progressKey, {
      running: false,
      result,
      lastSyncedAt: result.kind === "synced" ? result.at : previous?.lastSyncedAt,
    });
    if (result.kind === "synced" && result.applied) invalidate.all();
  } catch (error) {
    // A multi-device conflict can be applied locally before publishing its resolved version.
    if (choice?.id) invalidate.all();
    queryClient.setQueryData<SyncProgress>(progressKey, {
      ...previous,
      running: false,
      error: String(error),
    });
  }
}

export async function connectGoogle(copyLocal: boolean): Promise<void> {
  const restarting = await invoke<boolean>("google_sign_in", { copyLocal });
  if (!restarting) {
    await queryClient.invalidateQueries({ queryKey: statusKey });
    await runGoogleSync();
  }
}

export function disconnectGoogle(): Promise<void> {
  return invoke("google_sign_out");
}

export function useGoogleAutoSync(): void {
  const { data } = useGoogleStatus();
  const enabled = Boolean(data?.active && data.configured && data.email);
  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      if (navigator.onLine) void runGoogleSync();
    };
    const startup = window.setTimeout(sync, 1_500);
    const interval = window.setInterval(sync, 120_000);
    window.addEventListener("online", sync);
    return () => {
      window.clearTimeout(startup);
      window.clearInterval(interval);
      window.removeEventListener("online", sync);
    };
  }, [enabled]);
}
