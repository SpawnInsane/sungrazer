import html from "../index.html?raw";
import { describe, expect, it } from "vitest";

// The header mark is inline artwork, not a sprite icon: icon() in icons.ts
// hardcodes a 24px stroke-only viewBox, which cannot carry the gradient fill
// the app mark needs. Guard the markup so a refactor back to data-icon="…"
// fails here instead of shipping an empty tile.

function headerMark(): string {
  const start = html.indexOf('class="brand-mark"');
  expect(start).toBeGreaterThan(-1);
  const end = html.indexOf("brand-name", start);
  return html.slice(start, end === -1 ? undefined : end);
}

describe("workspace header mark", () => {
  it("renders the app mark inline rather than a sprite icon", () => {
    const mark = headerMark();
    expect(mark).toContain("<svg");
    expect(mark).toContain('viewBox="0 0 256 256"');
    expect(mark).not.toContain("data-icon");
  });

  it("keeps the header copy's gradient ids distinct", () => {
    const mark = headerMark();
    expect(mark).toContain('id="brandSun"');
    expect(mark).toContain('id="brandComet"');
  });

  it("draws the comet over the sun, not under it", () => {
    // Two passes of the same path: a wide dark keyline, then the gradient
    // stroke on top. Losing the keyline makes the tail disappear into the disc.
    const mark = headerMark();
    const keyline = mark.indexOf('stroke-width="30"');
    const stroke = mark.indexOf('url(#brandComet)', keyline);
    expect(keyline).toBeGreaterThan(-1);
    expect(stroke).toBeGreaterThan(keyline);
  });
});
