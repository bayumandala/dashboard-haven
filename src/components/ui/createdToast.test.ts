import { beforeEach, describe, expect, it, vi } from "vitest";

interface CapturedOptions {
  action: { onClick: () => Promise<void> };
}

const sonner = vi.hoisted(() => {
  const state = { options: undefined as CapturedOptions | undefined };
  return {
    success: vi.fn((_message: string, options: CapturedOptions) => {
      state.options = options;
      return 42;
    }),
    error: vi.fn(),
    state,
  };
});

vi.mock("sonner", () => ({ toast: sonner }));

import { CREATED_TOAST_DURATION_MS, toastCreated } from "./createdToast";

describe("toastCreated", () => {
  beforeEach(() => {
    sonner.success.mockClear();
    sonner.error.mockClear();
  });

  it("shows message + description with Batal action and 4s duration", async () => {
    const undo = vi.fn(() => Promise.resolve());
    const id = toastCreated("Tugas dibuat", "Belajar Rust", undo);

    expect(id).toBe(42);
    expect(sonner.success).toHaveBeenCalledWith("Tugas dibuat", {
      description: "Belajar Rust",
      duration: CREATED_TOAST_DURATION_MS,
      action: { label: "Batal", onClick: expect.any(Function) },
    });
    expect(CREATED_TOAST_DURATION_MS).toBe(4000);

    await sonner.state.options!.action.onClick();
    expect(undo).toHaveBeenCalledOnce();
    expect(sonner.error).not.toHaveBeenCalled();
  });

  it("reports error toast when undo fails", async () => {
    const undo = vi.fn(() => Promise.reject(new Error("db locked")));
    toastCreated("Proyek dibuat", "Skripsi", undo);

    await sonner.state.options!.action.onClick();
    await Promise.resolve();

    expect(sonner.error).toHaveBeenCalledWith("Gagal membatalkan");
  });
});
