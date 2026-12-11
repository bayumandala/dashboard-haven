import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { todayLocal } from "../../lib/dates";
import { useUiStore } from "../../stores/uiStore";
import { useCreateTask } from "./useTasks";

export function QuickCaptureBar() {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const captureFocusNonce = useUiStore((s) => s.captureFocusNonce);
  const summonedByHotkey = useUiStore((s) => s.summonedByHotkey);
  const clearSummon = useUiStore((s) => s.clearSummon);
  const createTask = useCreateTask();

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
        await createTask.mutateAsync({
          title,
          priority: "Reguler",
          dueDate: todayLocal(),
        });
        toast.success("Ditambahkan ke hari ini");
      } else {
        await createTask.mutateAsync({ title });
        toast.success("Masuk Inbox");
      }
      setValue("");
      inputRef.current?.focus();
    } catch {
      toast.error("Gagal menyimpan tugas");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input
        ref={inputRef}
        type="text"
        value={value}
        maxLength={500}
        placeholder="Tangkap ide / tugas cepat… (Ctrl+K)"
        aria-label="Tangkap ide / tugas cepat"
        className="h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-sand bg-cream px-3 text-sm text-forest placeholder:text-forest-muted/60"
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
      <Button
        type="button"
        variant="primary"
        className="shrink-0"
        disabled={createTask.isPending}
        onClick={() => void submit(true)}
      >
        + Tugas
      </Button>
    </div>
  );
}
