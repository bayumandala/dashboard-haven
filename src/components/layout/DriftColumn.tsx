import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { useNavigationDirection } from "../../hooks/useNavigationDirection";

interface DriftColumnProps {
  children: ReactNode;
  className?: string;
  /** Indeks visual kolom (0-based) untuk stagger searah momentum. */
  index?: number;
  /** Total kolom dalam grup stagger. */
  total?: number;
}

/**
 * Wrapper "Directional Drift": konten masuk dari sisi asal perpindahan tab.
 * Kanan (direction 1): stagger index*70ms, masuk dari translateX(16px).
 * Kiri (direction -1): urutan dibalik, masuk dari translateX(-16px).
 * Langkah ke-5 ke atas (posisi stagger >= 4) selalu delay 0ms.
 * Awal mount (0): fade halus 120ms tanpa drift (240ms di Home).
 */
export function DriftColumn({ children, className, index = 0, total = 1 }: DriftColumnProps) {
  const direction = useNavigationDirection();
  const step = direction === 1 ? index : direction === -1 ? Math.max(0, total - 1 - index) : 0;
  const delay = direction !== 0 && step < 4 ? step * 70 : 0;
  return (
    <div
      className={cn(
        direction === 1
          ? "drift-from-right"
          : direction === -1
            ? "drift-from-left"
            : "drift-fade",
        className,
      )}
      style={delay > 0 ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
