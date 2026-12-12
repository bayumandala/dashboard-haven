import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { qk, invalidate } from "../../app/queryClient";
import {
  createProject,
  listActiveProjectCards,
  listDeletedProjects,
  listProjectCardsByLifecycle,
  permanentDeleteProject,
  listProjectsForSelect,
  reorderProjects,
  restoreProject,
  softDeleteProject,
  updateProject,
  type ProjectFilter,
  type ProjectInput,
  type ProjectPatch,
} from "../../db/repos/projectsRepo";
import { listProjectTasks } from "../../db/repos/tasksRepo";
import type { ID, LifecycleStatus, ProjectCardData } from "../../types/domain";

export function useProjectCards(filter: ProjectFilter) {
  return useQuery({
    queryKey: qk.projectCards(filter),
    queryFn: () => listActiveProjectCards(filter),
  });
}

export function useProjectsByLifecycle(
  lifecycle: LifecycleStatus | "Semua",
  category: ProjectFilter,
) {
  return useQuery({
    queryKey: ["projects", "cards-by-lifecycle", lifecycle, category] as const,
    queryFn: () => listProjectCardsByLifecycle(lifecycle, category),
  });
}

export function useProjectTasks(projectId: ID | null) {
  return useQuery({
    queryKey: qk.projectTasks(projectId ?? ""),
    queryFn: () => listProjectTasks(projectId as ID),
    enabled: projectId !== null,
  });
}

export function useProjectsForSelect() {
  return useQuery({
    queryKey: ["projects", "select"] as const,
    queryFn: () => listProjectsForSelect(),
  });
}

export function useCreateProject() {
  return useMutation({
    mutationFn: (input: ProjectInput) => createProject(input),
    onSuccess: () => invalidate.projects(),
  });
}

export function useUpdateProject() {
  return useMutation({
    mutationFn: ({ id, patch }: { id: ID; patch: ProjectPatch }) =>
      updateProject(id, patch),
    onSuccess: () => invalidate.projects(),
  });
}

export function useReorderProjects() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: ID[]) => reorderProjects(orderedIds),
    onMutate: async (orderedIds) => {
      await qc.cancelQueries({ queryKey: ["projects", "cards"] });
      const previous = qc.getQueriesData<ProjectCardData[]>({
        queryKey: ["projects", "cards"],
      });
      const rank = new Map(orderedIds.map((id, idx) => [id, idx]));
      for (const [key, list] of previous) {
        if (!list) continue;
        const sorted = [...list].sort((a, b) => {
          const ra = rank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
          const rb = rank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
          return ra - rb;
        });
        qc.setQueryData(key, sorted);
      }
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx?.previous) return;
      for (const [key, list] of ctx.previous) {
        qc.setQueryData(key, list);
      }
    },
    onSettled: () => invalidate.projects(),
  });
}

export function useDeleteProject() {
  return useMutation({
    mutationFn: (id: ID) => softDeleteProject(id),
    onSuccess: () => invalidate.projects(),
  });
}

export function useRestoreProject() {
  return useMutation({
    mutationFn: (id: ID) => restoreProject(id),
    onSuccess: () => invalidate.projects(),
  });
}

export function useDeletedProjects() {
  return useQuery({
    queryKey: ["projects", "deleted"] as const,
    queryFn: () => listDeletedProjects(),
  });
}

export function usePermanentDeleteProject() {
  return useMutation({
    mutationFn: (id: ID) => permanentDeleteProject(id),
    onSuccess: () => invalidate.projects(),
  });
}
