import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../../lib/cn";
import { todayLocal } from "../../lib/dates";
import { useUiStore } from "../../stores/uiStore";
import { toastCreated } from "../../components/ui/createdToast";
import { useCreateTask, useDeleteTask } from "./useTasks";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";

export function QuickCaptureBar() {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const captureFocusNonce = useUiStore((s) => s.captureFocusNonce);
  const summonedByHotkey = useUiStore((s) => s.summonedByHotkey);
  const clearSummon = useUiStore((s) => s.clearSummon);
  const createTask = useCreateTask();
  const deleteTask = useDeleteTask();
  const hasText = value.trim().length > 0;

  useEffect(() => {
    if (captureFocusNonce === 0) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [captureFocusNonce]);

  async function submit(toToday: boolean): Promise<void> {
    const title = value.trim();
    if (!title || createTask.isPending) return;
    try {
      if (toToday) {
        const created = await createTask.mutateAsync({
          title,
          priority: "Reguler",
          dueDate: todayLocal(),
        });
        toastCreated("Ditambahkan ke hari ini", title, () => deleteTask.mutateAsync(created.id));
      } else {
        const created = await createTask.mutateAsync({ title });
        toastCreated("Masuk Inbox", title, () => deleteTask.mutateAsync(created.id));
      }
      setValue("");
      inputRef.current?.focus();
    } catch {
      toast.error("Gagal menyimpan tugas");
    }
  }

  return (
    <div className="flex h-11 items-center gap-1 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream pl-3 pr-3 shadow-[var(--shadow-card)] sm:h-9">
      <input
        id="quick-capture-input"
        ref={inputRef}
        type="text"
        aria-label="Tangkap cepat"
        value={value}
        maxLength={500}
        placeholder="Tangkap ide / tugas cepat… (Ctrl+K)"
        style={{ outline: "none" }}
        className="h-full min-w-0 flex-1 bg-transparent text-sm text-forest placeholder:text-forest-muted"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (summonedByHotkey) {
              void getCurrentWindow().hide();
              clearSummon();
            } else {
              e.currentTarget.blur();
            }
            return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            void submit(e.shiftKey);
          }
        }}
        onBlur={() => clearSummon()}
      />
      <span className="inline-flex w-11 shrink-0 items-center justify-center sm:w-8">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Kirim tugas"
              disabled={createTask.isPending}
              onClick={() => void submit(false)}
              className={cn(
                "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest active:bg-sand disabled:opacity-50",
                hasText && "bg-sand/60 text-forest",
              )}
            >
              <Send size={12} aria-hidden />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">
            Kirim ke Inbox
            <span data-slot="kbd">↵</span>
          </TooltipContent>
        </Tooltip>
      </span>
    </div>
  );
}
