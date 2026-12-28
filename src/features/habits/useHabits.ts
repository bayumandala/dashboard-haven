import { useMutation, useQuery } from "@tanstack/react-query";
import { qk, invalidate, queryClient } from "../../app/queryClient";
import { addDays } from "../../lib/dates";
import { consistency30, habitStreaks } from "../../lib/habitMath";
import {
  addHabitSubtask,
  archiveHabit,
  createHabit,
  deleteHabit,
  deleteHabitSubtask,
  listAllHabits,
  listCompletedHabitLogs,
  listHabitSubtasks,
  listHabitsToday,
  listLogsForHabit,
  listLogsInRange,
  listSubtaskLogsForDate,
  resetHabitProgress,
  restoreHabit,
  setHabitMetric,
  setHabitNote,
  setHabitStatus,
  toggleHabit,
  toggleHabitSubtask,
  updateHabit,
  type HabitInput,
  type HabitLog,
  type HabitPatch,
} from "../../db/repos/habitsRepo";
import {
  createSkillLog,
  listDeletedSkillLogs,
  listSkillLogs,
  permanentDeleteSkillLog,
  restoreSkillLog,
  softDeleteSkillLog,
  type SkillLogInput,
} from "../../db/repos/skillLogsRepo";
import type { Habit, HabitLogStatus, ID, LocalDate } from "../../types/domain";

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

export function useHabitLogsRange(from: LocalDate, to: LocalDate) {
  return useQuery({
    queryKey: ["habits", "logs", from, to] as const,
    queryFn: () => listLogsInRange(from, to),
  });
}

export function useHabitHistory(habitId: ID | null) {
  return useQuery({
    queryKey: ["habits", "history", habitId] as const,
    enabled: Boolean(habitId),
    queryFn: () => (habitId ? listLogsForHabit(habitId) : Promise.resolve([])),
  });
}

export function useHabitSubtasks(habitId?: ID) {
  return useQuery({
    queryKey: ["habits", "subtasks", habitId ?? "all"] as const,
    queryFn: () => listHabitSubtasks(habitId),
  });
}

export function useSubtaskLogsForDate(date: LocalDate) {
  return useQuery({
    queryKey: ["habits", "subtask-logs", date] as const,
    queryFn: () => listSubtaskLogsForDate(date),
  });
}

export function useToggleHabit() {
  return useMutation({
    mutationFn: ({ habitId, date, completed }: { habitId: ID; date: LocalDate; completed: boolean }) =>
      toggleHabit(habitId, date, completed),
    onSuccess: () => invalidate.habits(),
  });
}

export function useSetHabitStatus() {
  return useMutation({
    mutationFn: ({ habitId, date, status }: { habitId: ID; date: LocalDate; status: HabitLogStatus }) =>
      setHabitStatus(habitId, date, status),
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

export function useSetHabitNote() {
  return useMutation({
    mutationFn: ({ habitId, date, note }: { habitId: ID; date: LocalDate; note: string | null }) =>
      setHabitNote(habitId, date, note),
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

export function useResetHabitProgress() {
  return useMutation({
    mutationFn: (id: ID) => resetHabitProgress(id),
    onSuccess: () => invalidate.habits(),
  });
}

export function useDeleteHabit() {
  return useMutation({
    mutationFn: (id: ID) => deleteHabit(id),
    onSuccess: () => invalidate.habits(),
  });
}

export function useAddHabitSubtask() {
  return useMutation({
    mutationFn: ({ habitId, title }: { habitId: ID; title: string }) =>
      addHabitSubtask(habitId, title),
    onSuccess: () => invalidate.habits(),
  });
}

export function useDeleteHabitSubtask() {
  return useMutation({
    mutationFn: (subtaskId: ID) => deleteHabitSubtask(subtaskId),
    onSuccess: () => invalidate.habits(),
  });
}

export function useToggleHabitSubtask() {
  return useMutation({
    mutationFn: ({
      habitId,
      subtaskId,
      date,
      completed,
    }: {
      habitId: ID;
      subtaskId: ID;
      date: LocalDate;
      completed: boolean;
    }) => toggleHabitSubtask(habitId, subtaskId, date, completed),
    onSuccess: () => invalidate.habits(),
  });
}

export interface HabitMatrixData {
  habits: Habit[];
  logs: HabitLog[];
}

export function useHabitMatrix(weekStart: LocalDate, weekEnd: LocalDate) {
  return useQuery({
    queryKey: ["habits", "matrix", weekStart, weekEnd] as const,
    queryFn: async (): Promise<HabitMatrixData> => {
      const [all, logs] = await Promise.all([
        listAllHabits(),
        listLogsInRange(weekStart, weekEnd),
      ]);
      return { habits: all.filter((h) => h.isActive), logs };
    },
  });
}

export function useSkillLogs(limit?: number) {
  return useQuery({
    queryKey: ["skill-logs", limit ?? 50] as const,
    queryFn: () => listSkillLogs(limit),
  });
}

export function useCreateSkillLog() {
  return useMutation({
    mutationFn: (input: SkillLogInput) => createSkillLog(input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["skill-logs"] }),
  });
}

export function useDeleteSkillLog() {
  return useMutation({
    mutationFn: (id: ID) => softDeleteSkillLog(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["skill-logs"] }),
  });
}

export const useSoftDeleteSkillLog = useDeleteSkillLog;

export function useDeletedSkillLogs() {
  return useQuery({
    queryKey: ["skill-logs", "deleted"] as const,
    queryFn: () => listDeletedSkillLogs(),
  });
}

export function useRestoreSkillLog() {
  return useMutation({
    mutationFn: (id: ID) => restoreSkillLog(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["skill-logs"] }),
  });
}

export function usePermanentDeleteSkillLog() {
  return useMutation({
    mutationFn: (id: ID) => permanentDeleteSkillLog(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["skill-logs"] }),
  });
}
