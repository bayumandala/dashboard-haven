import { useMutation, useQuery } from "@tanstack/react-query";
import { qk, invalidate } from "../../app/queryClient";
import {
  getPreviousReview,
  getReview,
  upsertReview,
  type ReviewPatch,
} from "../../db/repos/reviewsRepo";
import {
  deferToTomorrow,
  listUnfinishedForClose,
  returnToBacklog,
  softDeleteTask,
} from "../../db/repos/tasksRepo";
import type { ID, LocalDate } from "../../types/domain";

export function usePreviousReview(today: LocalDate) {
  return useQuery({
    queryKey: qk.reviewPrevious(today),
    queryFn: () => getPreviousReview(today),
  });
}

export function useTodayReview(today: LocalDate) {
  return useQuery({
    queryKey: qk.review(today),
    queryFn: () => getReview(today),
  });
}

export function useUpsertReview(today: LocalDate) {
  return useMutation({
    mutationFn: (patch: ReviewPatch) => upsertReview(today, patch),
    onSuccess: () => invalidate.reviews(),
  });
}

export function useUnfinishedForClose(today: LocalDate, enabled: boolean = true) {
  return useQuery({
    queryKey: ["tasks", "unfinished-for-close", today] as const,
    queryFn: () => listUnfinishedForClose(today),
    enabled,
  });
}

export function useDeferToTomorrow() {
  return useMutation({
    mutationFn: ({ id, today }: { id: ID; today: LocalDate }) => deferToTomorrow(id, today),
    onSuccess: () => invalidate.tasks(),
  });
}

export function useReturnToBacklog() {
  return useMutation({
    mutationFn: (id: ID) => returnToBacklog(id),
    onSuccess: () => invalidate.tasks(),
  });
}

export function useSoftDeleteTask() {
  return useMutation({
    mutationFn: (id: ID) => softDeleteTask(id),
    onSuccess: () => invalidate.tasks(),
  });
}
