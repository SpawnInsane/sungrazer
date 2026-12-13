/**
 * Progress for a device or settings-export import.
 *
 * The import runs in stages, and the slow one is not the file: every saved
 * login is a write to the operating-system credential store, so a big export
 * spends most of its time there. Each stage owns a fixed band of the overall
 * percentage, so the ring only ever moves forward — a stage with nothing to do
 * jumps to the end of its band instead of rewinding — and the login stage gets
 * the widest band so its batches are visible.
 */

export type ImportStage = "reading" | "parsing" | "logins" | "devices";

const bands: Record<ImportStage, readonly [number, number]> = {
  reading: [2, 12],
  parsing: [12, 30],
  logins: [30, 90],
  devices: [90, 100],
};

/** Overall percentage for a stage `done` of `total` items through. */
export function importPercent(stage: ImportStage, done = 1, total = 1): number {
  const [start, end] = bands[stage];
  if (!(total > 0)) return start;
  const fraction = Math.min(1, Math.max(0, done / total));
  return Math.round(start + (end - start) * fraction);
}

function size(bytes: number) {
  const value = Math.max(0, bytes);
  return value >= 1024 * 1024 ? `${(value / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(value / 1024)} KB`;
}

/** What the window says under the ring while that stage runs. */
export function importLabel(stage: ImportStage, done = 0, total = 0): string {
  switch (stage) {
    case "reading":
      return total > 0 ? `Reading the file… ${size(done)} of ${size(total)}` : "Reading the file…";
    case "parsing":
      return "Reading sessions and saved logins…";
    case "logins":
      return total > 0 ? `Importing saved logins… ${done} of ${total}` : "Importing saved logins…";
    case "devices":
      return total > 0 ? `Saving ${total} ${total === 1 ? "device" : "devices"}…` : "Saving devices…";
  }
}

/** Dash offset that draws `percent` of a ring of `circumference`; 0 is a full circle. */
export function ringOffset(percent: number, circumference: number): number {
  const clamped = Math.min(100, Math.max(0, percent));
  return circumference * (1 - clamped / 100);
}
