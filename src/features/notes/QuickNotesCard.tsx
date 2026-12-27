import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { Pin } from "lucide-react";
import { useWorkspace } from "../../stores/workspace";
import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { qk } from "../../app/queryClient";
import { Card } from "../../components/ui/Card";
import { toastWithUndo } from "../../components/ui/createdToast";
import { getJson, getSetting, setJson, setSetting } from "../../db/repos/settingsRepo";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback";
import { useNearFullFill } from "../../hooks/useNearFullFill";
import { cn } from "../../lib/cn";
import { nowIso } from "../../lib/dates";
import {
  formatEdited,
  formatNoteDate,
  noteEditorMinHeight,
  noteTitle,
  upsertQuickNote,
  type QuickNote,
} from "./quickNotes";

const LIST_KEY = "quick_notes_list";
const LEGACY_KEY = "quick_notes";

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isQuickNote(value: unknown): value is QuickNote {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.body === "string" &&
    typeof v.createdAt === "string" &&
    typeof v.updatedAt === "string"
  );
}

async function loadNotes(): Promise<QuickNote[]> {
  const raw = await getJson<unknown>(LIST_KEY, []);
  const list = (Array.isArray(raw) ? raw.filter(isQuickNote) : []).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  if (list.length > 0) return list;

  // Migrasi sekali dari catatan tunggal lama; kunci lama dikosongkan agar tidak bangkit lagi.
  const legacy = await getSetting(LEGACY_KEY);
  if (!legacy?.trim()) return [];
  const now = nowIso();
  const migrated: QuickNote[] = [{ id: newId(), body: legacy, createdAt: now, updatedAt: now }];
  await setJson(LIST_KEY, migrated);
  await setSetting(LEGACY_KEY, "");
  return migrated;
}

export interface QuickNotesCardProps {
  /** Kabar aktif/tutup editor agar kartu saudara bisa mengalah/berbagi tinggi 1:1 di lg. */
  onEditingChange?: (editing: boolean) => void;
}

export function QuickNotesCard({ onEditingChange }: QuickNotesCardProps) {
  const pinned = useWorkspace(s => s.pinned);
  const { data: savedNotes, isPending, isError } = useQuery({
    queryKey: qk.setting(LIST_KEY),
    queryFn: loadNotes,
  });

  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [editing, setEditing] = useState<QuickNote | null>(null);
  const [editingSaved, setEditingSaved] = useState(false);
  const [editorMinHeight, setEditorMinHeight] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const notesRef = useRef<QuickNote[]>([]);
  const editingRef = useRef<QuickNote | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (savedNotes !== undefined && editingRef.current === null) {
      notesRef.current = savedNotes;
      setNotes(savedNotes);
    }
  }, [savedNotes]);

  async function persist(list: QuickNote[]): Promise<void> {
    try {
      await setJson(LIST_KEY, list);
      if (notesRef.current === list) setSaveError(false);
    } catch {
      if (notesRef.current === list) setSaveError(true);
    } finally {
      if (notesRef.current === list) setSaving(false);
    }
  }

  const saveDebounced = useDebouncedCallback((list: QuickNote[]) => {
    void persist(list);
  }, 600);

  function applyDraft(draft: QuickNote): void {
    const next = upsertQuickNote(notesRef.current, draft);
    notesRef.current = next;
    setNotes(next);
    setSaveError(false);
    setSaving(true);
    saveDebounced(next);
  }

  function openNote(note: QuickNote | null): void {
    const now = nowIso();
    const draft: QuickNote = note ?? { id: newId(), body: "", createdAt: now, updatedAt: now };
    const root = rootRef.current;
    setEditorMinHeight(root ? noteEditorMinHeight(root.offsetWidth, root.offsetHeight) : null);
    editingRef.current = draft;
    setEditing(draft);
    setEditingSaved(note !== null);
    setSaveError(false);
    onEditingChange?.(true);
  }

  function closeEditor(): void {
    saveDebounced.flush();
    editingRef.current = null;
    setEditing(null);
    setEditingSaved(false);
    setEditorMinHeight(null);
    onEditingChange?.(false);
  }

  function deleteEditing(): void {
    if (!editing) return;
    const deleted = editing;
    applyDraft({ ...deleted, body: "" });
    closeEditor();
    toastWithUndo("Catatan dihapus", noteTitle(deleted.body), async () => {
      saveDebounced.cancel();
      const next = upsertQuickNote(notesRef.current, deleted);
      notesRef.current = next;
      setNotes(next);
      await setJson(LIST_KEY, next);
      setSaveError(false);
    });
  }

  const fillLeftover = useNearFullFill(rootRef, {
    enabled: !editing,
    resetKey: notes.length,
  });

  return (
    <Card
      ref={rootRef}
      compact
      style={editing ? { minHeight: editorMinHeight ?? undefined } : undefined}
      className={cn(
        "flex min-h-42 flex-col gap-2",
        editing ? "flex-1" : fillLeftover && "lg:flex-1",
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-forest">Catatan kecil</h2>
        <div className="flex shrink-0 items-center gap-2">
          {saveError ? (
            <p role="alert" className="text-xs text-danger">
              Gagal menyimpan <button className="underline" onClick={() => void persist(notesRef.current)}>Coba lagi</button>
            </p>
          ) : null}
          {editing && !saveError && <span role="status" className="text-xs text-forest-muted">{saving ? "Menyimpan…" : editingSaved ? "Tersimpan" : ""}</span>}
          {editing && editingSaved ? (
            <button
              type="button"
              onClick={deleteEditing}
              aria-label="Hapus catatan"
              title="Hapus catatan"
              className="pressable inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-danger transition-colors hover:bg-danger-soft"
            >
              <Trash2 size={15} aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      {isPending ? (
        <PanelSkeleton shape="notes" label="Memuat catatan…"/>
      ) : isError ? (
        <p className="text-sm text-danger">Gagal memuat catatan kecil.</p>
      ) : editing ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <label className="flex min-h-0 flex-1 flex-col">
            <span className="sr-only">Catatan singkat mendadak</span>
            <textarea
              autoFocus
              value={editing.body}
              maxLength={1000}
              onChange={(e) => {
                const draft: QuickNote = { ...editing, body: e.target.value, updatedAt: nowIso() };
                editingRef.current = draft;
                setEditing(draft);
                applyDraft(draft);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeEditor();
              }}
              placeholder="Mulai tulis... Baris pertama menjadi judul."
              style={{ outline: "none" }}
              className="min-h-0 w-full flex-1 resize-none bg-transparent px-1 py-1 text-sm leading-relaxed text-forest placeholder:text-forest-muted"
            />
          </label>
          <div className="flex shrink-0 items-center justify-between gap-2 pt-2">
            <p className="min-w-0 truncate text-xs text-forest-muted">
              Diedit {formatEdited(editing.updatedAt)}
            </p>
            <button
              type="button"
              onClick={closeEditor}
              className="pressable shrink-0 rounded-[var(--radius-control)] bg-sage px-3 py-1.5 text-sm font-semibold text-cream hover:bg-sage-strong"
            >
              Selesai
            </button>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => openNote(null)}
            className="w-full shrink-0 truncate rounded-[var(--radius-control)] border border-[var(--color-control-border)]/50 bg-cream/70 px-3 py-2 text-left text-sm text-forest-muted transition-colors hover:bg-sand/50"
          >
            Mulai tulis...
          </button>
          <ul className="min-h-0 flex-1 overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable]">
            {notes.length === 0 ? (
              <li className="px-1 py-2 text-sm text-forest-muted">Belum ada catatan.</li>
            ) : (
              [...notes].sort((a,b) => Number(pinned.includes(b.id)) - Number(pinned.includes(a.id))).map((note, i) => (
                <li key={note.id} className="flex items-center border-b border-sand last:border-b-0">
                  <button type="button" className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-sand" aria-label={pinned.includes(note.id) ? "Lepaskan sematan" : "Sematkan catatan"} aria-pressed={pinned.includes(note.id)}
                    onClick={() => useWorkspace.setState({pinned: pinned.includes(note.id) ? pinned.filter(id => id !== note.id) : [...pinned,note.id]})}>
                    <Pin size={14} fill={pinned.includes(note.id) ? "currentColor" : "none"}/>
                  </button>
                  <button
                    type="button"
                    onClick={() => openNote(note)}
                    className={cn(
                      "flex w-full items-baseline gap-2 px-1 py-2 text-left transition-colors hover:bg-sand/50",
                      i === 0 && "rounded-t-[var(--radius-control)]",
                      i === notes.length - 1 && "rounded-b-[var(--radius-control)]",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-forest">
                      {noteTitle(note.body)}
                    </span>
                    <span className="shrink-0 text-xs text-forest-muted">
                      {formatNoteDate(note.updatedAt)}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </>
      )}
    </Card>
  );
}
