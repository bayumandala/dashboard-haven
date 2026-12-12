import { useMutation, useQuery } from "@tanstack/react-query";
import { qk, invalidate } from "../../app/queryClient";
import {
  getPreviousReview,
  getReview,
  listReviewsInRange,
  upsertReview,
  type ReviewPatch,
} from "../../db/repos/reviewsRepo";
import { useToday } from "../../hooks/useToday";
import { addDays } from "../../lib/dates";
import {
  deferToTomorrow,
  listUnfinishedForClose,
  returnToBacklog,
  softDeleteTask,
} from "../../db/repos/tasksRepo";
import type { DailyReview, ID, LocalDate } from "../../types/domain";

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

export interface ReviewHistorySummary {
  avgEnergyScore: number | null;
  avgFocusScore: number | null;
  closedDays: number;
  totalWins: number;
}

export interface ReviewsHistoryData {
  reviews: DailyReview[];
  summary: ReviewHistorySummary;
}

function avg(scores: Array<number | null>): number | null {
  const values = scores.filter((s): s is number => s !== null);
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function summarizeReviews(reviews: DailyReview[]): ReviewHistorySummary {
  return {
    avgEnergyScore: avg(reviews.map((r) => r.energyScore)),
    avgFocusScore: avg(reviews.map((r) => r.focusScore)),
    closedDays: reviews.filter((r) => r.closedAt !== null).length,
    totalWins: reviews.filter((r) => r.dailyWin !== null && r.dailyWin.trim() !== "").length,
  };
}

export function useReviewsHistory(days: number) {
  const today = useToday();
  const from = addDays(today, -(days - 1));
  return useQuery({
    queryKey: ["reviews", "history", days, today] as const,
    queryFn: async (): Promise<ReviewsHistoryData> => {
      const reviews = await listReviewsInRange(from, today);
      return { reviews, summary: summarizeReviews(reviews) };
    },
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
