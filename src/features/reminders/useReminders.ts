import { useQuery } from "@tanstack/react-query";
import { qk } from "../../app/queryClient";
import { getReminderCounts } from "../../db/repos/remindersRepo";
import type { LocalDate } from "../../types/domain";

export function useReminders(today: LocalDate) {
  return useQuery({
    queryKey: qk.reminders(today),
    queryFn: () => getReminderCounts(today),
  });
}
