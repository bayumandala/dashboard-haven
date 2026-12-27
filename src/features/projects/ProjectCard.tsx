import type { CSSProperties, MouseEventHandler, PointerEvent } from "react";
import { ArrowUpToLine, Check, GripVertical } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { IconButton } from "../../components/ui/IconButton";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { cn } from "../../lib/cn";
import { deadlineLabel } from "../../lib/projectMath";
import type { HealthStatus, LocalDate, ProjectCardData } from "../../types/domain";
import { useMoveTaskToToday } from "../tasks/useTasks";

const HEALTH_STYLES: Record<HealthStatus, { badge: string; dot: string }> = {
  Aman: { badge: "bg-sage-soft", dot: "bg-sage-strong" },
  Berisiko: { badge: "bg-warn-soft", dot: "bg-warn-strong" },
  Terhambat: { badge: "bg-danger-soft", dot: "bg-danger" },
};

const DEADLINE_TONE = {
  muted: "text-forest-muted",
  warn: "text-warn-text",
  danger: "text-danger",
} as const;

export interface ProjectCardProps {
  project: ProjectCardData;
  today: LocalDate;
  onEdit: (project: ProjectCardData) => void;
  onAddStep: (project: ProjectCardData) => void;
  moveUp?: () => void;
  moveDown?: () => void;
  isDragging?: boolean;
  isDragOver?: boolean;
  onPointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
  onClickCapture?: MouseEventHandler<HTMLDivElement>;
  style?: CSSProperties;
}

export function ProjectCard({
  project,
  today,
  onEdit,
  onAddStep,
  moveUp, moveDown,
  isDragging,
  isDragOver,
  onPointerDown,
  onClickCapture,
  style,
}: ProjectCardProps) {
  const moveToToday = useMoveTaskToToday();
  const label = deadlineLabel(project.deadline, today);
  const health = HEALTH_STYLES[project.healthStatus];
  const next = project.nextAction;
  const clampedPct = Math.min(100, Math.max(0, project.progressPct));

  return (
    <div
      data-project-id={project.id}
      onPointerDown={onPointerDown}
      onClickCapture={onClickCapture}
      style={style}
      className={cn("project-entry email-row-in shrink-0", isDragging && "select-none")}
    >
    {(moveUp || moveDown) && <div className="project-order" onPointerDown={e => e.stopPropagation()}>
      <button type="button" disabled={!moveUp} onClick={moveUp} aria-label={`Naikkan proyek ${project.name}`}>Naik</button>
      <button type="button" disabled={!moveDown} onClick={moveDown} aria-label={`Turunkan proyek ${project.name}`}>Turun</button>
    </div>}
    {/* Ring inset: ring luar biasa terpotong tepi scrollport daftar proyek. */}
    <Card
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-none border-0 border-b px-1 pt-2 pb-3 shadow-none cursor-grab active:cursor-grabbing transition-[opacity,box-shadow,transform]",
        isDragging && "scale-[0.98] opacity-60",
        isDragOver && "inset-ring-[3px] inset-ring-sage bg-sage-soft/20",
      )}
    >
      <button
        type="button"
        onClick={() => onEdit(project)}
        className="flex min-w-0 flex-col gap-1.5 text-left"
        title={project.name}
      >
        <div className="flex min-w-0 w-full items-center gap-1.5">
          <GripVertical size={15} aria-hidden className="shrink-0 text-forest-muted" />
          <span className="min-w-0 flex-1 line-clamp-2 font-display text-base font-semibold text-forest">
            {project.name}
          </span>
        </div>
        <div className="flex min-w-0 w-full items-center justify-between gap-1.5">
          {label ? (
            <span className={cn("shrink-0 text-xs font-medium tabular-nums", DEADLINE_TONE[label.tone])}>
              {label.text}
            </span>
          ) : (
            <span />
          )}
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="inline-flex shrink-0 items-center rounded-full bg-sage-soft/70 px-2 text-xs text-forest">
              {project.category}
            </span>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-2 text-xs text-forest",
                health.badge,
              )}
            >
              <span aria-hidden className={cn("size-1.5 rounded-full", health.dot)} />
              {project.healthStatus}
            </span>
          </div>
        </div>
      </button>

      <div className="flex min-w-0 items-center gap-2">
        <div
          className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-sand"
          role="progressbar"
          aria-label="Progres proyek"
          aria-valuenow={clampedPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="progress-fill h-full w-full rounded-full bg-sage-strong"
            style={
              {
                transform: `scaleX(${clampedPct / 100})`,
                "--progress": clampedPct / 100,
              } as CSSProperties
            }
          />
        </div>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-forest">
          {clampedPct}%
        </span>
      </div>

      {project.healthStatus !== "Aman" && project.blockerNote ? (
        <p className="truncate text-sm italic text-forest-muted">{project.blockerNote}</p>
      ) : null}

      <div className="hidden" />

      {/* -mt-1: teks ter-center di baris setinggi tombol 32px, jarak visualnya ke garis disamakan dengan progress bar ke garis. */}
      {next ? (
        <div className="-mt-1 flex min-w-0 items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-xs text-forest" title={next.title}>
            Berikutnya · {next.title}
          </span>
          {next.dueDate === today ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[var(--radius-control)] px-2 text-sm text-forest-muted"
            >
              <Check size={16} aria-hidden />
              Hari ini
            </button>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <IconButton
                  aria-label="Angkat ke tugas hari ini"
                  disabled={moveToToday.isPending}
                  onClick={() => moveToToday.mutate({ id: next.id, today })}
                >
                  <ArrowUpToLine size={16} aria-hidden />
                </IconButton>
              </TooltipTrigger>
              <TooltipContent>Angkat ke tugas hari ini</TooltipContent>
            </Tooltip>
          )}
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-xs text-forest-muted">
            Belum ada langkah berikutnya
          </span>
          <button
            type="button"
            onClick={() => onAddStep(project)}
            className="inline-flex min-h-8 shrink-0 items-center rounded-[var(--radius-control)] px-2 text-xs text-forest underline underline-offset-2"
          >
            Langkah baru
          </button>
        </div>
      )}
    </Card>
    </div>
  );
}
