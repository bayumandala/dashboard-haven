import { toast } from "sonner";

export const CREATED_TOAST_DURATION_MS = 4000;

/**
 * Standar global toast mutasi project: toast setelah tambah/hapus/arsip item
 * selalu lewat sini (judul + subtitle + tombol Batal selama 4 detik), bukan
 * toast.success polos. Undo untuk tambah = hapus item baru; undo untuk
 * hapus/arsip = restore item (soft-delete di repo wajib punya restore).
 */
export function toastWithUndo(
  message: string,
  description: string,
  undo: () => Promise<unknown>,
): string | number {
  return toast.success(message, {
    description,
    duration: CREATED_TOAST_DURATION_MS,
    action: {
      label: "Batal",
      onClick: () => {
        void undo().catch(() => toast.error("Gagal membatalkan"));
      },
    },
  });
}

/** Alias untuk toast item baru (undo = hapus item baru). */
export const toastCreated = toastWithUndo;
