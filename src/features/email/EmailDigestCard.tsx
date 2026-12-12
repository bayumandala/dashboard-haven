import { useState, type ReactNode } from "react";
import { Archive, ExternalLink, Sparkles } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { cn } from "../../lib/cn";
import { toLocalDate } from "../../lib/dates";
import type { EmailCategory, EmailDigest, LocalDate } from "../../types/domain";
import { useProjectsForSelect } from "../projects/useProjects";
import { AiSummaryDialog } from "./AiSummaryDialog";
import {
  useArchiveEmail,
  useCreateTaskFromEmail,
  useLinkEmailProject,
  useOpenOriginalEmail,
} from "./useEmailDigests";

const CATEGORY_BADGE: Record<EmailCategory, string> = {
  Action: "bg-danger-soft text-danger",
  Schedule: "bg-sage-soft text-forest",
  FYI: "bg-sand text-forest-muted",
};

function formatReceived(receivedAt: string, today?: LocalDate): string {
  const date = new Date(receivedAt);
  if (Number.isNaN(date.getTime())) return "";
  const time = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  if (!today) {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }
  const receivedDay = toLocalDate(date);
  if (receivedDay === today) return time;
  const yesterday = toLocalDate(new Date(new Date(`${today}T00:00:00`).getTime() - 86_400_000));
  if (receivedDay === yesterday) return `Kemarin, ${time}`;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export interface EmailDigestCardProps {
  digest: EmailDigest;
  today?: LocalDate;
  extraActions?: ReactNode;
  onAiSummary?: (digest: EmailDigest) => void;
}

export function EmailDigestCard({ digest, today, extraActions, onAiSummary }: EmailDigestCardProps) {
  const openOriginal = useOpenOriginalEmail();
  const createTaskFromEmail = useCreateTaskFromEmail();
  const linkProject = useLinkEmailProject();
  const archiveEmail = useArchiveEmail();
  const { data: projects } = useProjectsForSelect();
  const [projectOpen, setProjectOpen] = useState(false);
  const [localAiDigest, setLocalAiDigest] = useState<EmailDigest | null>(null);

  const handleAiSummary = () => {
    if (onAiSummary) {
      onAiSummary(digest);
    } else {
      setLocalAiDigest(digest);
    }
  };

  const isTaskCreated = digest.triageStatus === "task_created";
  const receivedLabel = formatReceived(digest.receivedAt, today);

  return (
    <article className="flex flex-col gap-1.5 rounded-[var(--radius-control)] border border-sand bg-cream p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium",
            CATEGORY_BADGE[digest.category],
          )}
        >
          {digest.category}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-forest">
          {digest.senderName}
        </span>
        {receivedLabel ? (
          <span className="shrink-0 text-xs text-forest-muted">{receivedLabel}</span>
        ) : null}
        {digest.threadCount > 1 ? (
          <span className="inline-flex shrink-0 items-center rounded-full bg-sand px-2 py-0.5 text-xs text-forest-muted">
            {digest.threadCount} pesan
          </span>
        ) : null}
      </div>

      <h3 className="text-sm font-semibold text-forest">{digest.subject}</h3>
      {digest.extractiveSummary ? (
        <p className="text-sm text-forest-muted">{digest.extractiveSummary}</p>
      ) : null}
      {digest.aiSummary ? (
        <div className="rounded-[var(--radius-control)] bg-sage-soft/60 px-2.5 py-2">
          <p className="text-xs font-medium text-forest">Ringkasan AI</p>
          <p className="text-sm text-forest">{digest.aiSummary}</p>
        </div>
      ) : null}
      {digest.linkedProjectName ? (
        <p className="text-xs text-forest-muted">Proyek: {digest.linkedProjectName}</p>
      ) : null}

      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => openOriginal.mutate(digest.entryId)}
          disabled={openOriginal.isPending}
          aria-label="Buka email asli"
          title="Buka email asli"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-sm text-forest hover:bg-sand/60 active:bg-sand disabled:opacity-50 sm:min-h-9"
        >
          <ExternalLink size={14} aria-hidden />
          Buka
        </button>
        <button
          type="button"
          onClick={handleAiSummary}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-sm text-forest hover:bg-sand/60 active:bg-sand disabled:opacity-50 sm:min-h-9"
        >
          <Sparkles size={14} aria-hidden />
          {digest.aiSummary ? "Ringkas Ulang" : "Ringkas AI"}
        </button>
        <button
          type="button"
          onClick={() => createTaskFromEmail.mutate(digest)}
          disabled={isTaskCreated || createTaskFromEmail.isPending}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-sm text-forest hover:bg-sand/60 active:bg-sand disabled:opacity-50 sm:min-h-9"
        >
          {isTaskCreated ? "Sudah jadi tugas" : "+ Jadi Tugas"}
        </button>
        <Popover open={projectOpen} onOpenChange={setProjectOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Kaitkan proyek"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-sm text-forest hover:bg-sand/60 active:bg-sand disabled:opacity-50 sm:min-h-9"
            >
              + Proyek
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56 p-1">
            {!projects || projects.length === 0 ? (
              <p className="px-2 py-1.5 text-sm text-forest-muted">Belum ada proyek aktif</p>
            ) : (
              <div className="flex max-h-60 flex-col overflow-y-auto">
                {projects.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => {
                      linkProject.mutate({ digestId: digest.id, projectId: project.id });
                      setProjectOpen(false);
                    }}
                    className="flex h-11 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sage-soft/60 sm:h-9"
                  >
                    <span className="min-w-0 flex-1 truncate">{project.name}</span>
                  </button>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>
        <button
          type="button"
          onClick={() => archiveEmail.mutate(digest.id)}
          disabled={archiveEmail.isPending}
          aria-label="Arsipkan"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-sm text-forest-muted hover:bg-sand/60 hover:text-forest active:bg-sand disabled:opacity-50 sm:min-h-9"
        >
          <Archive size={14} aria-hidden />
          Arsipkan
        </button>
        {extraActions}
      </div>
      {localAiDigest ? (
        <AiSummaryDialog
          digest={localAiDigest}
          open={true}
          onOpenChange={(open) => {
            if (!open) setLocalAiDigest(null);
          }}
        />
      ) : null}
    </article>
  );
}
