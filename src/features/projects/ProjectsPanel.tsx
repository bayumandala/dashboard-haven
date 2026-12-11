import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { cn } from "../../lib/cn";
import type { LocalDate, Project, ProjectCardData } from "../../types/domain";
import type { ProjectFilter } from "../../db/repos/projectsRepo";
import { ProjectCard } from "./ProjectCard";
import { ProjectDialog } from "./ProjectDialog";
import { useProjectCards } from "./useProjects";

const FILTERS: readonly ProjectFilter[] = ["Kerja", "Pribadi", "Semua"];

export interface ProjectsPanelProps {
  today: LocalDate;
}

export function ProjectsPanel({ today }: ProjectsPanelProps) {
  const [filter, setFilter] = useState<ProjectFilter>("Semua");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [focusTaskInput, setFocusTaskInput] = useState(false);
  const { data, isPending, isError } = useProjectCards(filter);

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

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title="PROYEK AKTIF"
        right={
          <div className="flex items-center gap-2">
            <div role="radiogroup" aria-label="Filter kategori proyek" className="flex gap-1">
              {FILTERS.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={filter === option}
                  onClick={() => setFilter(option)}
                  className={cn(
                    "h-8 rounded-full px-3 text-sm",
                    filter === option
                      ? "bg-sage font-medium text-forest"
                      : "text-forest-muted hover:bg-sand/60 hover:text-forest",
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
            <Button type="button" variant="primary" className="h-8" onClick={openCreate}>
              <Plus size={16} aria-hidden />
              + Proyek
            </Button>
          </div>
        }
      />

      {isPending ? (
        <p className="text-sm text-forest-muted">Memuat proyek aktif…</p>
      ) : isError || !data ? (
        <p className="text-sm text-danger">Gagal memuat proyek aktif.</p>
      ) : data.length === 0 ? (
        <EmptyState
          title="Belum ada proyek aktif"
          action={
            <Button type="button" variant="primary" onClick={openCreate}>
              <Plus size={16} aria-hidden />
              + Proyek
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {data.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              today={today}
              onEdit={openEdit}
              onAddStep={openAddStep}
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
    </section>
  );
}
