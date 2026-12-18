import { describe, expect, it } from "vitest";
import { formatBytes, initials, titleFromMessage } from "@/lib/utils";

describe("formatBytes", () => {
  it("formats common sizes", () => {
    expect(formatBytes(0)).toBe("0 KB");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});

describe("initials", () => {
  it("uses the first letters of two names", () => {
    expect(initials("Asha Patil")).toBe("AP");
    expect(initials("Ravi")).toBe("R");
    expect(initials(null)).toBe("MG");
  });
});

describe("titleFromMessage", () => {
  it("limits conversation titles to eight words", () => {
    expect(titleFromMessage("what causes a persistent dry cough at night in adults")).toBe(
      "what causes a persistent dry cough at night",
    );
  });

  it("truncates long words safely", () => {
    const title = titleFromMessage("a".repeat(200));
    expect(title.length).toBeLessThanOrEqual(70);
  });
});
