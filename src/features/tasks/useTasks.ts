import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { qk, invalidate } from "../../app/queryClient";
import {
  createTask,
  demoteToSupporting,
  MitSlotsFullError,
  listAllTasks,
  listDeletedTasks,
  listTodayRows,
  permanentDeleteTask,
  moveToToday,
  promoteToMit,
  restoreTask,
  setTaskDone,
  softDeleteTask,
  updateTask,
  type NewTaskInput,
  type TaskPatch,
} from "../../db/repos/tasksRepo";
import { bucketTodayTasks } from "../../lib/taskBuckets";
import type { ID, LocalDate } from "../../types/domain";
import type { TaskListFilters } from "../../db/repos/tasksRepo";

export type { TaskListFilters } from "../../db/repos/tasksRepo";

export function useCreateTask() {
  return useMutation({
    mutationFn: (input: NewTaskInput) => createTask(input),
    onSuccess: () => invalidate.tasks(),
  });
}

export function useAllTasks(filters: TaskListFilters) {
  return useQuery({
    queryKey: ["tasks", "all", filters] as const,
    queryFn: () => listAllTasks(filters),
  });
}

export function useTodayTasks(today: LocalDate) {
  return useQuery({
    queryKey: qk.tasksToday(today),
    queryFn: async () => bucketTodayTasks(await listTodayRows(today), today),
  });
}

function toastMitFull(error: unknown): void {
  if (error instanceof MitSlotsFullError) {
    toast.error("Slot MIT penuh (maks 3). Turunkan salah satu dulu.");
  }
}

export function useSetTaskDone() {
  return useMutation({
    mutationFn: ({ id, done }: { id: ID; done: boolean }) => setTaskDone(id, done),
    onSuccess: () => invalidate.tasks(),
  });
}

export function usePromoteToMit() {
  return useMutation({
    mutationFn: ({ id, today }: { id: ID; today: LocalDate }) => promoteToMit(id, today),
    onSuccess: () => invalidate.tasks(),
    onError: toastMitFull,
  });
}

export function useDemoteToSupporting() {
  return useMutation({
    mutationFn: (id: ID) => demoteToSupporting(id),
    onSuccess: () => invalidate.tasks(),
  });
}

export function useMoveTaskToToday() {
  return useMutation({
    mutationFn: ({ id, today }: { id: ID; today: LocalDate }) => moveToToday(id, today),
    onSuccess: () => invalidate.tasks(),
  });
}

export function useUpdateTask() {
  return useMutation({
    mutationFn: ({ id, patch }: { id: ID; patch: TaskPatch }) => updateTask(id, patch),
    onSuccess: () => invalidate.tasks(),
    onError: toastMitFull,
  });
}

export function useDeleteTask() {
  return useMutation({
    mutationFn: (id: ID) => softDeleteTask(id),
    onSuccess: () => invalidate.tasks(),
  });
}

export function useRestoreTask() {
  return useMutation({
    mutationFn: (id: ID) => restoreTask(id),
    onSuccess: () => invalidate.tasks(),
  });
}

export function useDeletedTasks() {
  return useQuery({
    queryKey: ["tasks", "deleted"] as const,
    queryFn: () => listDeletedTasks(),
  });
}

export function usePermanentDeleteTask() {
  return useMutation({
    mutationFn: (id: ID) => permanentDeleteTask(id),
    onSuccess: () => invalidate.tasks(),
  });
}
