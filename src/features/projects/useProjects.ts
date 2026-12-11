import { useMutation, useQuery } from "@tanstack/react-query";
import { qk, invalidate } from "../../app/queryClient";
import {
  createProject,
  listActiveProjectCards,
  listProjectsForSelect,
  softDeleteProject,
  updateProject,
  type ProjectFilter,
  type ProjectInput,
  type ProjectPatch,
} from "../../db/repos/projectsRepo";
import { listProjectTasks } from "../../db/repos/tasksRepo";
import type { ID } from "../../types/domain";

export function useProjectCards(filter: ProjectFilter) {
  return useQuery({
    queryKey: qk.projectCards(filter),
    queryFn: () => listActiveProjectCards(filter),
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

export function useDeleteProject() {
  return useMutation({
    mutationFn: (id: ID) => softDeleteProject(id),
    onSuccess: () => invalidate.projects(),
  });
}
