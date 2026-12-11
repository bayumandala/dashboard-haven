import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { invalidate, qk } from "../../app/queryClient";
import { Card } from "../../components/ui/Card";
import { getSetting, setSetting } from "../../db/repos/settingsRepo";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback";

const QUICK_NOTES_KEY = "quick_notes";

export function QuickNotesCard() {
  const { data: savedNote, isPending, isError } = useQuery({
    queryKey: qk.setting(QUICK_NOTES_KEY),
    queryFn: () => getSetting(QUICK_NOTES_KEY),
  });

  const saveMutation = useMutation({
    mutationFn: (value: string) => setSetting(QUICK_NOTES_KEY, value),
    onSuccess: () => invalidate.settings(),
  });

  const [note, setNote] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const dirtyRef = useRef(false);
  const noteRef = useRef("");

  useEffect(() => {
    if (!dirtyRef.current && savedNote !== undefined) {
      const next = savedNote ?? "";
      setNote(next);
      noteRef.current = next;
    }
  }, [savedNote]);

  async function saveNote(value: string): Promise<void> {
    try {
      await saveMutation.mutateAsync(value);
      if (noteRef.current === value) {
        setShowSaved(true);
        setSaveError(false);
      }
    } catch {
      if (noteRef.current === value) {
        setShowSaved(false);
        setSaveError(true);
      }
    }
  }

  const saveNoteDebounced = useDebouncedCallback((value: string) => {
    void saveNote(value);
  }, 600);

  return (
    <Card compact className="flex aspect-[3/2] shrink-0 flex-col gap-2">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-forest">Catatan Kecil</h2>
        {showSaved ? (
          <span role="status" aria-live="polite" className="text-xs text-forest-muted">
            Tersimpan
          </span>
        ) : null}
      </div>

      {isPending ? (
        <p className="text-sm text-forest-muted">Memuat catatan…</p>
      ) : isError ? (
        <p className="text-sm text-danger">Gagal memuat catatan kecil.</p>
      ) : (
        <label className="flex min-h-0 flex-1 flex-col gap-1">
          <span className="sr-only">Catatan singkat mendadak</span>
          <textarea
            value={note}
            maxLength={1000}
            onChange={(e) => {
              const value = e.target.value;
              setNote(value);
              noteRef.current = value;
              dirtyRef.current = true;
              setShowSaved(false);
              setSaveError(false);
              saveNoteDebounced(value);
            }}
            onBlur={() => {
              saveNoteDebounced.flush();
              dirtyRef.current = false;
            }}
            placeholder="Tulis catatan singkat mendadak…"
            style={{ outline: "none" }}
            className="min-h-0 w-full flex-1 resize-none rounded-[var(--radius-control)] border border-[var(--color-control-border)]/50 bg-cream/70 px-3 py-2 text-sm leading-relaxed text-forest placeholder:text-forest-muted"
          />
          {saveError ? (
            <p role="alert" className="shrink-0 text-xs text-danger">
              Gagal menyimpan catatan.
            </p>
          ) : null}
        </label>
      )}
    </Card>
  );
}
