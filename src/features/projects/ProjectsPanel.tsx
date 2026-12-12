import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { Plus } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { cn } from "../../lib/cn";
import { swapProjectIds } from "../../lib/projectMath";
import type { ID, LocalDate, Project, ProjectCardData } from "../../types/domain";
import type { ProjectFilter } from "../../db/repos/projectsRepo";
import { ProjectCard } from "./ProjectCard";
import { ProjectDialog } from "./ProjectDialog";
import { useNearFullFill } from "../../hooks/useNearFullFill";
import { useProjectCards, useReorderProjects } from "./useProjects";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";

const FILTERS: readonly ProjectFilter[] = ["Kerja", "Pribadi", "Semua"];

export interface ProjectsPanelProps {
  today: LocalDate;
}

export function ProjectsPanel({ today }: ProjectsPanelProps) {
  const [filter, setFilter] = useState<ProjectFilter>("Semua");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [focusTaskInput, setFocusTaskInput] = useState(false);
  const [draggingId, setDraggingId] = useState<ID | null>(null);
  const [dragOverId, setDragOverId] = useState<ID | null>(null);
  const filterRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dragStateRef = useRef<{
    id: ID;
    startX: number;
    startY: number;
    active: boolean;
    overId: ID | null;
  } | null>(null);
  const justDraggedRef = useRef(false);
  const { data, isPending, isError } = useProjectCards(filter);
  const reorderProjects = useReorderProjects();

  useEffect(() => {
    function handlePointerMove(e: globalThis.PointerEvent): void {
      const state = dragStateRef.current;
      if (!state) return;

      if (!state.active) {
        const dx = e.clientX - state.startX;
        const dy = e.clientY - state.startY;
        if (dx * dx + dy * dy < 36) return;
        state.active = true;
        setDraggingId(state.id);
      }

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const targetEl = el?.closest<HTMLElement>("[data-project-id]");
      const overId = targetEl?.dataset.projectId ?? null;
      const nextOver = overId && overId !== state.id ? overId : null;
      if (nextOver !== state.overId) {
        state.overId = nextOver;
        setDragOverId(nextOver);
      }
    }

    function handlePointerEnd(): void {
      const state = dragStateRef.current;
      if (!state) return;
      dragStateRef.current = null;

      if (state.active) {
        justDraggedRef.current = true;
        requestAnimationFrame(() => {
          justDraggedRef.current = false;
        });
        if (state.overId && state.overId !== state.id && data) {
          const nextIds = swapProjectIds(
            data.map((p) => p.id),
            state.id,
            state.overId,
          );
          reorderProjects.mutate(nextIds);
        }
      }

      setDraggingId(null);
      setDragOverId(null);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [data, reorderProjects]);

  function handleCardPointerDown(id: ID, e: PointerEvent<HTMLDivElement>): void {
    if (e.button !== 0) return;
    dragStateRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      overId: null,
    };
  }

  function handleCardClickCapture(e: MouseEvent<HTMLDivElement>): void {
    if (!justDraggedRef.current) return;
    e.preventDefault();
    e.stopPropagation();
  }

  function handleFilterKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const isNext = e.key === "ArrowRight" || e.key === "ArrowDown";
    const isPrev = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!isNext && !isPrev) return;
    e.preventDefault();
    const index = FILTERS.indexOf(filter);
    const next = isNext
      ? (index + 1) % FILTERS.length
      : (index - 1 + FILTERS.length) % FILTERS.length;
    setFilter(FILTERS[next]);
    filterRefs.current[next]?.focus();
  }

  function openCreate(): void {
    setEditingProject(null);
    setFocusTaskInput(false);
    setDialogOpen(true);
  }

  function openEdit(project: ProjectCardData): void {
    setEditingProject(project);
    setFocusTaskInput(false);
    setDialogOpen(true);
  }

  function openAddStep(project: ProjectCardData): void {
    setEditingProject(project);
    setFocusTaskInput(true);
    setDialogOpen(true);
  }

  function handleDialogOpenChange(open: boolean): void {
    setDialogOpen(open);
    if (!open) {
      setEditingProject(null);
      setFocusTaskInput(false);
    }
  }

  const rootRef = useRef<HTMLDivElement>(null);
  const fillLeftover = useNearFullFill(rootRef, { resetKey: data?.length ?? 0 });

  return (
    <Card
      ref={rootRef}
      compact
      className={cn(
        "flex flex-col gap-3 lg:min-h-0",
        fillLeftover ? "lg:flex-1" : "lg:flex-initial",
      )}
    >
      <div className="shrink-0 flex flex-col gap-1.5">
        <SectionHeader
          title="Proyek Aktif"
          right={
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={openCreate}
                  aria-label="Tambah proyek"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft"
                >
                  <Plus size={11} aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>Tambah proyek</TooltipContent>
            </Tooltip>
          }
        />
        <div
          role="radiogroup"
          aria-label="Filter kategori proyek"
          onKeyDown={handleFilterKeyDown}
          className="relative grid w-full grid-cols-3 gap-0.5 rounded-full border border-sand bg-cream p-0.5"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute top-0.5 bottom-0.5 rounded-full bg-[#1E252E] transition-[left,width] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{
              left: `calc(2px + ${FILTERS.indexOf(filter)} * ((100% - 8px) / 3 + 2px))`,
              width: "calc((100% - 8px) / 3)",
            }}
          />
          {FILTERS.map((option, i) => (
            <button
              key={option}
              ref={(el) => {
                filterRefs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={filter === option}
              tabIndex={filter === option ? 0 : -1}
              onClick={() => setFilter(option)}
              className={cn(
                "relative z-10 h-5 w-full rounded-full bg-transparent px-2.5 text-xs transition-colors",
                filter === option
                  ? "font-medium text-[#F7F5F0]"
                  : "text-forest-muted hover:bg-sand/60 hover:text-forest",
              )}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {isPending ? (
        <p className="text-sm text-forest-muted">Memuat proyek aktif…</p>
      ) : isError || !data ? (
        <p className="text-sm text-danger">Gagal memuat proyek aktif.</p>
      ) : data.length === 0 ? (
        <EmptyState
          title="Belum ada proyek aktif"
          action={
            <Button
              type="button"
              variant="primary"
              className="bg-[#646E7A] text-[#F7F5F0] hover:bg-[#646E7A]/90 active:bg-[#646E7A]/80"
              onClick={openCreate}
            >
              <Plus size={16} aria-hidden />
              Proyek
            </Button>
          }
        />
      ) : (
        <div className={cn("flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-gutter:stable] lg:-mr-3 lg:pr-1", draggingId && "select-none")}>
          {data.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              today={today}
              onEdit={openEdit}
              onAddStep={openAddStep}
              isDragging={draggingId === project.id}
              isDragOver={dragOverId === project.id}
              onPointerDown={(e) => handleCardPointerDown(project.id, e)}
              onClickCapture={handleCardClickCapture}
            />
          ))}
        </div>
      )}

      <ProjectDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        project={editingProject}
        focusTaskInput={focusTaskInput}
      />
    </Card>
  );
}
