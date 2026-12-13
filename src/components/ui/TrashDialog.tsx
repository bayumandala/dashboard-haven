import { useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { EmptyState } from "./EmptyState";

export interface TrashItem {
  id: string;
  title: string;
  meta?: string;
  deletedAt: string;
}

export type TrashDialogItem = TrashItem;

export interface TrashDialogProps {
  label: string;
  description: string;
  items: TrashItem[];
  isPending?: boolean;
  onRestore: (id: string) => void;
  onPermanentDelete?: (id: string) => void;
  busy?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

function formatDeletedAt(deletedAt: string): string {
  const date = new Date(deletedAt);
  if (Number.isNaN(date.getTime())) return deletedAt;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function TrashDialog({
  label,
  description,
  items,
  isPending = false,
  onRestore,
  onPermanentDelete,
  busy = false,
  open,
  onOpenChange,
  hideTrigger = false,
}: TrashDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const dialogOpen = open ?? internalOpen;

  function setDialogOpen(next: boolean): void {
    if (open === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  }
  const disabled = busy || isPending;

  const handlePermanentDelete = (item: TrashItem) => {
    if (!onPermanentDelete) return;
    if (
      window.confirm(
        `Hapus permanen "${item.title}"? Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      onPermanentDelete(item.id);
    }
  };

  return (
    <>
      {!hideTrigger ? (
      <Button variant="ghost" onClick={() => setDialogOpen(true)} disabled={isPending}>
        <Trash2 size={16} aria-hidden />
        {label}
        {items.length > 0 ? (
          <span className="inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-sand px-1.5 text-xs font-semibold text-forest">
            {items.length}
          </span>
        ) : null}
      </Button>
      ) : null}
      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={label}
        description={description}
      >
        {items.length === 0 ? (
          <EmptyState
            compact
            title="Sampah kosong"
            description="Tidak ada item yang terhapus."
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-sand bg-cream px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-forest">
                    {item.title}
                  </p>
                  {item.meta ? (
                    <p className="truncate text-xs text-forest-muted">{item.meta}</p>
                  ) : null}
                  <p className="text-xs text-forest-muted">
                    Dihapus {formatDeletedAt(item.deletedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="soft"
                    onClick={() => onRestore(item.id)}
                    disabled={disabled}
                  >
                    <RotateCcw size={14} aria-hidden />
                    Pulihkan
                  </Button>
                  {onPermanentDelete ? (
                    <Button
                      variant="danger"
                      onClick={() => handlePermanentDelete(item)}
                      disabled={disabled}
                    >
                      <Trash2 size={14} aria-hidden />
                      Hapus Permanen
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </>
  );
}
