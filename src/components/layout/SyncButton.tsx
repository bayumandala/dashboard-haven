import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cloud } from "lucide-react";
import { qk } from "../../app/queryClient";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/Popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/Tooltip";
import { IconButton } from "../ui/IconButton";
import { SyncHubPopover } from "../../features/sync/SyncHubPopover";
import { useGoogleProgress } from "../../features/sync/googleSync";
import { getSetting } from "../../db/repos/settingsRepo";
import { listSyncSources } from "../../integrations/syncRegistry";
import { todayLocal } from "../../lib/dates";
import { syncHubIndicator } from "../../lib/syncIndicator";
import { cn } from "../../lib/cn";
import type { SyncSourceStatus } from "../../types/integrations";

export function SyncButton() {
  const [open, setOpen] = useState(false);
  const { data: google } = useGoogleProgress();
  const { data: backupDir } = useQuery({
    queryKey: qk.setting("backup.dir"),
    queryFn: () => getSetting("backup.dir"),
  });
  const { data: lastStatus } = useQuery({
    queryKey: qk.setting("backup.last_status"),
    queryFn: () => getSetting("backup.last_status"),
  });
  const { data: lastAt } = useQuery({
    queryKey: qk.setting("backup.last_at"),
    queryFn: () => getSetting("backup.last_at"),
  });

  const { data: sourceStatuses } = useQuery({
    queryKey: qk.syncSources,
    queryFn: () =>
      Promise.all(listSyncSources().map((s) => s.getStatus())),
  });
  const sources: SyncSourceStatus[] = sourceStatuses ?? [];
  const latest = Math.max(0, ...sources.map(s => s.lastSyncedAt ? Date.parse(s.lastSyncedAt) || 0 : 0));
  const indicator = google?.error || google?.result?.kind === "conflict" ? "warning" : syncHubIndicator(
    {
      backupDirSet: Boolean(backupDir),
      lastBackupStatus: lastStatus ?? null,
      lastBackupAt: lastAt ?? null,
      sources,
    },
    todayLocal(),
  );

  return (
    <Tooltip>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <TooltipTrigger asChild>
        <IconButton
          aria-label={
            indicator === "warning"
              ? "Sinkronisasi dan keamanan data (perlu perhatian)"
              : indicator === "healthy"
                ? "Sinkronisasi dan keamanan data (aman)"
                : "Sinkronisasi dan keamanan data"
          }
          className={cn(
            indicator === "healthy" && "text-sage-strong",
            indicator === "neutral" && "text-forest-muted",
          )}
        >
          <Cloud size={18} aria-hidden />
          {indicator === "warning" ? (
            <span
              aria-hidden
              className="absolute top-1 right-1 h-2 w-2 rounded-full bg-warn-strong"
            />
          ) : null}
        </IconButton>
        </TooltipTrigger>
      </PopoverTrigger>
      <PopoverContent className="max-h-[75dvh] w-[var(--width-popover-sync)] overflow-y-auto">
        <SyncHubPopover />
      </PopoverContent>
    </Popover>
    <TooltipContent side="bottom">Sinkronisasi dan keamanan data{latest > 0 && ` · Terakhir ${new Date(latest).toLocaleString("id-ID")}`}</TooltipContent>
    </Tooltip>
  );
}
