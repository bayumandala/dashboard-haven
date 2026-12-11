import { useMutation, useQuery } from "@tanstack/react-query";
import { qk, invalidate } from "../../app/queryClient";
import { addDays } from "../../lib/dates";
import { consistency30, habitStreaks } from "../../lib/habitMath";
import {
  archiveHabit,
  createHabit,
  listAllHabits,
  listCompletedHabitLogs,
  listHabitsToday,
  listLogsInRange,
  restoreHabit,
  setHabitMetric,
  toggleHabit,
  updateHabit,
  type HabitInput,
  type HabitPatch,
} from "../../db/repos/habitsRepo";
import type { ID, LocalDate } from "../../types/domain";

export function useHabitsToday(today: LocalDate) {
  return useQuery({
    queryKey: qk.habitsToday(today),
    queryFn: () => listHabitsToday(today),
  });
}

export function useHabitConsistency(today: LocalDate) {
  return useQuery({
    queryKey: qk.habitConsistency(today),
    queryFn: async () => {
      const [habits, logs] = await Promise.all([
        listAllHabits(),
        listLogsInRange(addDays(today, -29), today),
      ]);
      return consistency30(
        habits.filter((h) => h.isActive),
        logs,
        today,
      );
    },
  });
}

export function useHabitStreaks(today: LocalDate) {
  return useQuery({
    queryKey: qk.habitStreaks(today),
    queryFn: async () => {
      const logs = await listCompletedHabitLogs(today);
      return habitStreaks(logs, today);
    },
  });
}

export function useAllHabits() {
  return useQuery({
    queryKey: ["habits", "all"] as const,
    queryFn: () => listAllHabits(),
  });
}

export function useToggleHabit() {
  return useMutation({
    mutationFn: ({ habitId, date, completed }: { habitId: ID; date: LocalDate; completed: boolean }) =>
      toggleHabit(habitId, date, completed),
    onSuccess: () => invalidate.habits(),
  });
}

export function useSetHabitMetric() {
  return useMutation({
    mutationFn: ({ habitId, date, value }: { habitId: ID; date: LocalDate; value: number | null }) =>
      setHabitMetric(habitId, date, value),
    onSuccess: () => invalidate.habits(),
  });
}

export function useCreateHabit() {
  return useMutation({
    mutationFn: (input: HabitInput) => createHabit(input),
    onSuccess: () => invalidate.habits(),
  });
}

export function useUpdateHabit() {
  return useMutation({
    mutationFn: ({ id, patch }: { id: ID; patch: HabitPatch }) => updateHabit(id, patch),
    onSuccess: () => invalidate.habits(),
  });
}

export function useArchiveHabit() {
  return useMutation({
    mutationFn: (id: ID) => archiveHabit(id),
    onSuccess: () => invalidate.habits(),
  });
}

export function useRestoreHabit() {
  return useMutation({
    mutationFn: (id: ID) => restoreHabit(id),
    onSuccess: () => invalidate.habits(),
  });
}
