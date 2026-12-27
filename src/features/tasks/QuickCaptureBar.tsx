import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useProjectsForSelect } from "../projects/useProjects";
import { Plus, Send } from "lucide-react";
import { cn } from "../../lib/cn";
import type { Importance } from "../../types/domain";
import { todayLocal } from "../../lib/dates";
import { useUiStore } from "../../stores/uiStore";
import { toastCreated } from "../../components/ui/createdToast";
import { useCreateTask, useDeleteTask } from "./useTasks";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";

export function QuickCaptureBar() {
  const [error, setError] = useState("");
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const captureFocusNonce = useUiStore((s) => s.captureFocusNonce);
  const summonedByHotkey = useUiStore((s) => s.summonedByHotkey);
  const clearSummon = useUiStore((s) => s.clearSummon);
  const createTask = useCreateTask();
  const deleteTask = useDeleteTask();
  const { data: projects } = useProjectsForSelect();
  const [date, setDate] = useState("");
  const [importance, setImportance] = useState<Importance>("Med");
  const [target, setTarget] = useState("Inbox");
  const [projectId, setProjectId] = useState("");
  function clearDraft() {
    setError("");
    setValue("");
    setTarget("Inbox");
    setDate("");
    setImportance("Med");
    setProjectId("");
  }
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
      const priority = target === "MIT" ? "MIT" : toToday || target === "Reguler" ? "Reguler" : "Inbox";
      const dueDate = priority === "Inbox" ? null : toToday || !date ? todayLocal() : date;
      const created = await createTask.mutateAsync({
        title, priority, projectId: projectId || null,
        dueDate, importance,
      });
      toastCreated(priority === "Inbox" ? "Masuk Inbox" : dueDate === todayLocal() ? "Ditambahkan ke hari ini" : "Tugas dijadwalkan", title, () => deleteTask.mutateAsync(created.id));
      clearDraft();
      requestAnimationFrame(() => inputRef.current?.focus());
    } catch (error) {
      setError(error instanceof Error ? error.message : "Gagal menyimpan tugas");
      inputRef.current?.focus();
    }
  }

  return (
    <div className="capture">
      <div className="flex h-12 items-center gap-2 px-3">
      <Plus size={18} aria-hidden />
      <input
        id="quick-capture-input"
        ref={inputRef}
        type="text"
        aria-label="Tangkap cepat"
        aria-describedby={error ? "capture-error" : undefined}
        value={value}
        maxLength={500}
        placeholder="Ada yang perlu dicatat?"
        readOnly={createTask.isPending}
        style={{ outline: "none" }}
        className="h-full min-w-0 flex-1 bg-transparent text-sm text-forest placeholder:text-forest-muted"
        onChange={(e) => {setError(""); setValue(e.target.value);}}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || createTask.isPending) return;
          if (e.key === "Escape") {
            clearDraft();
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
      {!hasText ? <kbd>Ctrl K</kbd> : <span className="inline-flex w-11 shrink-0 items-center justify-center sm:w-8">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Kirim tugas"
              disabled={createTask.isPending}
              onClick={() => void submit(false)}
              className={cn(
                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest active:bg-sand disabled:opacity-50",
                hasText && "bg-sand/60 text-forest",
              )}
            >
              <Send size={16} aria-hidden />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">
            Simpan tugas
            <span data-slot="kbd">↵</span>
          </TooltipContent>
        </Tooltip>
      </span>}
      </div>
      {error && <p id="capture-error" role="alert" className="px-3 pb-2 text-sm text-danger">{error}</p>}
      {hasText && <div className="flex flex-wrap items-center gap-2 border-t border-sand px-3 py-2 text-sm">
        <select disabled={createTask.isPending} aria-label="Tujuan tugas" value={target} onChange={e => {setTarget(e.target.value); if (e.target.value === "Inbox") setDate("");}}>
          <option>Inbox</option><option value="Reguler">Terjadwal</option><option value="MIT">Prioritas utama</option>
        </select>
        <input className="min-h-9 min-w-0 rounded-lg border border-control-border px-2" type="date" aria-label="Tanggal tugas" title="Tanggal tugas" disabled={createTask.isPending}
          value={target === "Inbox" ? "" : date || todayLocal()} onChange={e => { setDate(e.target.value); if (target === "Inbox") setTarget("Reguler"); }}/>
        <select aria-label="Tingkat kepentingan" disabled={createTask.isPending} value={importance} onChange={e => setImportance(e.target.value as Importance)}>
          <option value="Low">Rendah</option><option value="Med">Sedang</option><option value="High">Tinggi</option>
        </select>
        <select disabled={createTask.isPending} aria-label="Proyek" value={projectId} onChange={e => setProjectId(e.target.value)}>
          <option value="">Tanpa proyek</option>
          {projects?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="ml-auto min-h-9 rounded-xl bg-sage px-3 font-semibold" disabled={createTask.isPending} onClick={() => void submit(false)}>Simpan</button>
      </div>}
    </div>
  );
}
