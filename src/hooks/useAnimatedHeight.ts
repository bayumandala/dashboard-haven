import { useCallback, useRef } from "react";

/* Durasi sama dengan .expand-grid (Collapsible Inbox/Tugas Pendukung). */
export const HEIGHT_ANIMATION_MS = 220;

export interface BoxSize {
  height: number;
  width: number;
}

export function shouldAnimateHeight(
  prev: BoxSize | null,
  next: BoxSize,
  reducedMotion: boolean,
): boolean {
  if (!prev || reducedMotion) return false;
  if (prev.height <= 0 || next.height <= 0) return false;
  /* Perubahan lebar = reflow responsif (resize/focus mode), jangan dilawan animasi. */
  if (Math.abs(next.width - prev.width) > 0.5) return false;
  return Math.abs(next.height - prev.height) >= 2;
}

/* Animasi ancestor + transisi expand-grid descendant bersamaan menghasilkan
   buka-setengah-lalu-full: WAAPI menarget snapshot tengah, grid terus tumbuh
   terpotong overflow:hidden, lalu snap ke tinggi alami di akhir. */
export function hasActiveExpandGrid(el: HTMLElement): boolean {
  return Array.from(el.querySelectorAll(".expand-grid")).some(
    (grid) => grid.getAnimations().length > 0,
  );
}

const GRID_SETTLE_MS = 250;

export function animateHeight(el: HTMLElement, from: number, to: number, easing: string): Animation | null {
  if (typeof el.animate !== "function") return null;
  const prevOverflow = el.style.overflow;
  el.style.overflow = "hidden";
  /* Tinggi animasi < konten di frame tengah: scrollbar descendant overflow-y-auto
     akan muncul-hilang sesaat. CSS [data-height-animating] membuat thumb/track transparan
     selama animasi tanpa mengubah lebar scrollbar (baris tidak bergeser). */
  el.dataset.heightAnimating = "";
  const animation = el.animate(
    [{ height: `${from}px` }, { height: `${to}px` }],
    { duration: HEIGHT_ANIMATION_MS, easing },
  );
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    el.style.overflow = prevOverflow;
    delete el.dataset.heightAnimating;
  };
  animation.finished.then(restore, restore);
  return animation;
}

/**
 * Callback ref animasi tinggi: container memanjang/memendek halus (220ms)
 * saat kontennya berubah, bukan snap. Shortcut: perubahan saat animasi
 * berjalan diabaikan; delta sisanya dianimasikan pada observasi berikutnya.
 */
export function useAnimatedHeight<T extends HTMLElement = HTMLElement>(enabled = true) {
  const nodeRef = useRef<T | null>(null);
  const observerRef = useRef<ResizeObserver | null>(null);
  const prevRef = useRef<BoxSize | null>(null);
  const animatingRef = useRef(false);
  const animationRef = useRef<Animation | null>(null);
  const lastGridActiveRef = useRef(0);

  const detach = useCallback(() => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    animationRef.current?.cancel();
    animationRef.current = null;
    animatingRef.current = false;
    prevRef.current = null;
    lastGridActiveRef.current = 0;
    nodeRef.current = null;
  }, []);

  /* Cleanup via ref null saat unmount/node ganti; effect cleanup akan mematikan observer tanpa re-attach saat remount StrictMode. */
  return useCallback(
    (node: T | null) => {
      detach();
      if (!node || !enabled || typeof ResizeObserver === "undefined") return;
      nodeRef.current = node;
      const observer = new ResizeObserver(() => {
        const el = nodeRef.current;
        if (!el || animatingRef.current) return;
        const next: BoxSize = { height: el.offsetHeight, width: el.offsetWidth };
        const prev = prevRef.current;
        prevRef.current = next;
        /* Expand-grid descendant sedang/selesai transisi: biarkan grid yang
           menganimasikan; Card mengikuti tinggi alami tanpa WAAPI kedua. */
        if (hasActiveExpandGrid(el)) {
          lastGridActiveRef.current = performance.now();
          return;
        }
        if (lastGridActiveRef.current > 0 && performance.now() - lastGridActiveRef.current < GRID_SETTLE_MS) return;
        const reduced =
          typeof window !== "undefined" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!shouldAnimateHeight(prev, next, reduced) || !prev) return;
        const easing =
          getComputedStyle(document.documentElement).getPropertyValue("--ease-haven").trim() ||
          "cubic-bezier(0.22, 1, 0.36, 1)";
        animatingRef.current = true;
        const animation = animateHeight(el, prev.height, next.height, easing);
        if (!animation) {
          animatingRef.current = false;
          return;
        }
        animationRef.current = animation;
        const done = () => {
          if (animationRef.current === animation) {
            animationRef.current = null;
            animatingRef.current = false;
          }
        };
        animation.finished.then(done, done);
      });
      observer.observe(node);
      observerRef.current = observer;
    },
    [detach, enabled],
  );
}
