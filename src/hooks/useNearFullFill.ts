import { useEffect, useRef, useState, type RefObject } from "react";

/** Gap kolom Home (gap-4) antara kartu ini dan kartu saudaranya. */
const SIBLING_GAP_PX = 16;

/** Animasi tinggi Card 220ms: ukur ulang sekali setelah selesai. */
const SETTLE_RECHECK_MS = 260;

/** true bila space sisa (setelah tinggi natural) kurang dari 10% tinggi total kontainer induk. */
export function shouldFillLeftover(leftover: number, total: number): boolean {
  if (total <= 0) return false;
  return leftover < total * 0.1;
}

/**
 * true bila kartu boleh mengisi sisa space: hanya jika sisa setelah tinggi
 * naturalnya kurang dari 10% tinggi total kontainer induk. Space berubah
 * (resize/saudara berubah) atau resetKey berubah (jumlah item) memaksa
 * ukur ulang dari tinggi natural.
 */
export function useNearFullFill(
  rootRef: RefObject<HTMLElement | null>,
  options: { enabled?: boolean; resetKey?: unknown } = {},
): boolean {
  const { enabled = true, resetKey } = options;
  const [available, setAvailable] = useState(0);
  const [total, setTotal] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(false);
  const prevResetKeyRef = useRef(resetKey);

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  useEffect(() => {
    const root = rootRef.current;
    const parent = root?.parentElement;
    if (!root || !parent || typeof ResizeObserver === "undefined") return;

    const sibling =
      parent.firstElementChild && parent.firstElementChild !== root
        ? (parent.firstElementChild as HTMLElement)
        : null;

    const measure = () => {
      const siblingHeight = sibling ? sibling.offsetHeight + SIBLING_GAP_PX : 0;
      setTotal(parent.clientHeight);
      setAvailable(Math.max(0, parent.clientHeight - siblingHeight));
      if (expandedRef.current) setExpanded(false);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    if (sibling) observer.observe(sibling);
    return () => observer.disconnect();
  }, [rootRef]);

  useEffect(() => {
    if (resetKey !== prevResetKeyRef.current) {
      prevResetKeyRef.current = resetKey;
      if (expanded) {
        setExpanded(false);
        return;
      }
    }
    if (!enabled) {
      if (expanded) setExpanded(false);
      return;
    }
    if (expanded) return;

    const check = () => {
      const root = rootRef.current;
      if (!root || available <= 0 || total <= 0) return false;
      if (shouldFillLeftover(available - root.offsetHeight, total)) {
        setExpanded(true);
        return true;
      }
      return false;
    };

    if (check()) return;
    const timer = window.setTimeout(check, SETTLE_RECHECK_MS);
    return () => window.clearTimeout(timer);
  }, [available, enabled, expanded, resetKey, rootRef, total]);

  return enabled && expanded;
}
