import { useMutation } from "@tanstack/react-query";
import { invalidate } from "../../app/queryClient";
import { createTask, type NewTaskInput } from "../../db/repos/tasksRepo";

export function useCreateTask() {
  return useMutation({
    mutationFn: (input: NewTaskInput) => createTask(input),
    onSuccess: () => invalidate.tasks(),
  });
}
