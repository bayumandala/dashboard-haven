import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("joins truthy classes and ignores falsy values", () => {
    expect(cn("a", false && "b")).toBe("a");
  });
});
