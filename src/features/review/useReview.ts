import { useQuery } from "@tanstack/react-query";
import { qk } from "../../app/queryClient";
import { getPreviousReview } from "../../db/repos/reviewsRepo";
import type { LocalDate } from "../../types/domain";

export function usePreviousReview(today: LocalDate) {
  return useQuery({
    queryKey: qk.reviewPrevious(today),
    queryFn: () => getPreviousReview(today),
  });
}
