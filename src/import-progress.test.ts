import { describe, expect, it } from "vitest";
import { importLabel, importPercent, ringOffset } from "./import-progress";

describe("import progress", () => {
  it("fills each stage's band without ever moving backwards", () => {
    expect(importPercent("reading", 0, 100)).toBe(2);
    expect(importPercent("reading", 100, 100)).toBe(12);
    expect(importPercent("parsing", 1, 1)).toBe(30);
    expect(importPercent("logins", 0, 40)).toBe(30);
    expect(importPercent("logins", 20, 40)).toBe(60);
    expect(importPercent("logins", 40, 40)).toBe(90);
    expect(importPercent("devices", 0, 25)).toBe(90);
    expect(importPercent("devices", 25, 25)).toBe(100);
  });

  it("keeps a stage with nothing to count inside its own band", () => {
    expect(importPercent("logins", 5, 0)).toBe(30);
    expect(importPercent("logins", 0, 0)).toBe(30);
    expect(importPercent("devices", 0, 0)).toBe(90);
  });

  it("clamps a batch that overshoots the login count", () => {
    expect(importPercent("logins", 60, 40)).toBe(90);
    expect(importPercent("reading", 10, 5)).toBe(12);
  });

  it("names the stage that is running, with countable work", () => {
    expect(importLabel("reading", 0, 344_000)).toBe("Reading the file… 0 KB of 336 KB");
    expect(importLabel("reading", 2 * 1024 * 1024, 32 * 1024 * 1024)).toBe("Reading the file… 2.0 MB of 32.0 MB");
    expect(importLabel("parsing")).toBe("Reading sessions and saved logins…");
    expect(importLabel("logins", 12, 40)).toBe("Importing saved logins… 12 of 40");
    expect(importLabel("devices", 87, 87)).toBe("Saving 87 devices…");
    expect(importLabel("devices", 1, 1)).toBe("Saving 1 device…");
  });

  it("turns a percentage into a ring dash offset", () => {
    const circumference = 2 * Math.PI * 40;
    expect(ringOffset(0, circumference)).toBeCloseTo(circumference);
    expect(ringOffset(50, 200)).toBe(100);
    expect(ringOffset(100, circumference)).toBe(0);
    expect(ringOffset(140, 200)).toBe(0);
    expect(ringOffset(-20, 200)).toBe(200);
  });
});
