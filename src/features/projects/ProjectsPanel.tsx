import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { Plus } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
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
const FILTER_OPTIONS = FILTERS.map((option) => ({ value: option, label: option }));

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
          title="Proyek aktif"
          right={
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={openCreate}
                  aria-label="Tambah proyek"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft"
                >
                  <Plus size={16} aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>Tambah proyek</TooltipContent>
            </Tooltip>
          }
        />
        <SegmentedControl
          aria-label="Filter kategori proyek"
          size="xs"
          fullWidth
          value={filter}
          options={FILTER_OPTIONS}
          onValueChange={setFilter}
        />
      </div>

      {isPending ? (
        <PanelSkeleton shape="projects" label="Memuat proyek aktif…"/>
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
        <div
          key={filter}
          className={cn("flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-gutter:stable] lg:-mr-3 lg:pr-1", draggingId && "select-none")}
        >
          {data.map((project, i) => (
            <ProjectCard
              key={project.id}
              project={project}
              today={today}
              onEdit={openEdit}
              onAddStep={openAddStep}
              moveUp={i > 0 ? () => reorderProjects.mutate(swapProjectIds(data.map(p => p.id),project.id,data[i-1].id)) : undefined}
              moveDown={i < data.length - 1 ? () => reorderProjects.mutate(swapProjectIds(data.map(p => p.id),project.id,data[i+1].id)) : undefined}
              isDragging={draggingId === project.id}
              isDragOver={dragOverId === project.id}
              onPointerDown={(e) => handleCardPointerDown(project.id, e)}
              onClickCapture={handleCardClickCapture}
              style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}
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
