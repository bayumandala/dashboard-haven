import { describe, expect, it, vi } from "vitest";
import { animateHeight, hasActiveExpandGrid, shouldAnimateHeight } from "./useAnimatedHeight";

describe("shouldAnimateHeight", () => {
  const prev = { height: 100, width: 300 };

  it("animates growth and shrink at same width", () => {
    expect(shouldAnimateHeight(prev, { height: 180, width: 300 }, false)).toBe(true);
    expect(shouldAnimateHeight(prev, { height: 60, width: 300 }, false)).toBe(true);
  });

  it("skips first size, tiny delta, zero height", () => {
    expect(shouldAnimateHeight(null, { height: 180, width: 300 }, false)).toBe(false);
    expect(shouldAnimateHeight(prev, { height: 101, width: 300 }, false)).toBe(false);
    expect(shouldAnimateHeight({ height: 0, width: 300 }, { height: 180, width: 300 }, false)).toBe(false);
  });

  it("skips width-driven reflow and reduced motion", () => {
    expect(shouldAnimateHeight(prev, { height: 180, width: 320 }, false)).toBe(false);
    expect(shouldAnimateHeight(prev, { height: 180, width: 300 }, true)).toBe(false);
  });
});

describe("hasActiveExpandGrid", () => {
  const fakeEl = (animations: unknown[][]) =>
    ({
      querySelectorAll: () => animations.map((list) => ({ getAnimations: () => list })),
    }) as unknown as HTMLElement;

  it("detects a transitioning expand-grid descendant", () => {
    expect(hasActiveExpandGrid(fakeEl([[{}]]))).toBe(true);
    expect(hasActiveExpandGrid(fakeEl([[], []], ))).toBe(false);
    expect(hasActiveExpandGrid(fakeEl([]))).toBe(false);
  });
});

describe("animateHeight", () => {
  it("animates height px 220ms and restores overflow after finish", async () => {
    const animation = { finished: Promise.resolve() };
    const animate = vi.fn(() => animation);
    const el = { animate, style: { overflow: "" }, dataset: {} } as unknown as HTMLElement;

    const result = animateHeight(el, 100, 180, "cubic-bezier(0.22, 1, 0.36, 1)");

    expect(result).toBe(animation);
    expect(animate).toHaveBeenCalledWith(
      [{ height: "100px" }, { height: "180px" }],
      { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    expect(el.style.overflow).toBe("hidden");
    expect(el.dataset.heightAnimating).toBe("");
    await animation.finished;
    await Promise.resolve();
    expect(el.style.overflow).toBe("");
    expect(el.dataset.heightAnimating).toBeUndefined();
  });

  it("returns null when WAAPI unavailable", () => {
    const el = { style: { overflow: "" } } as unknown as HTMLElement;
    expect(animateHeight(el, 100, 180, "ease")).toBeNull();
    expect(el.style.overflow).toBe("");
  });
});
