/**
 * Line-oriented helpers for multiline clipboard pastes.
 *
 * A paste that contains line breaks submits one command per line, so the
 * confirmation dialog reports how many lines it would run. Pasting slowly —
 * one line at a time — is what lets a busy console or a remote shell keep up
 * with the input instead of dropping characters. These helpers keep that
 * processing independent of the DOM so it can be unit tested.
 */

/** Longest per-line pause the paste dialog accepts, in milliseconds. */
export const PASTE_DELAY_MAX_MS = 60_000;

/** True when the clipboard text spans more than one line. */
export function hasLineBreak(text: string): boolean {
  return /[\r\n]/.test(text);
}

/** Line breaks as the terminal sends them: every CRLF or LF becomes CR. */
export function normalizeLineBreaks(text: string): string {
  return text.replace(/\r?\n/g, "\r");
}

/** Lines a paste would submit; a single trailing break does not add a line. */
export function countPasteLines(text: string): number {
  if (!text) return 0;
  const breaks = text.match(/\r\n|\r|\n/g)?.length ?? 0;
  return /[\r\n]$/.test(text) ? breaks : breaks + 1;
}

/** Split text into per-line chunks on normalised CR breaks, keeping each CR. */
export function splitPasteLines(text: string): string[] {
  const normalized = normalizeLineBreaks(text);
  if (!normalized) return [];
  return normalized.match(/[^\r]*\r|[^\r]+$/g) ?? [];
}

/** Clamp the delay typed into the paste dialog. */
export function clampPasteDelay(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(PASTE_DELAY_MAX_MS, Math.max(0, Math.round(value)));
}

/** Whether a paste is worth pacing, i.e. a delay was set and lines remain. */
export function shouldPacePaste(chunks: readonly string[], delayMs: number): boolean {
  return clampPasteDelay(delayMs) > 0 && chunks.length > 1;
}

/**
 * Whether a paste needs the confirmation dialog. Every multiline paste does,
 * including one going to an application that enabled bracketed paste: the
 * prompt guards against running commands by accident, and bracketed paste only
 * changes how the text is framed, not whether it can run lines.
 */
export function needsPasteConfirmation(text: string, promptEnabled: boolean): boolean {
  return promptEnabled && hasLineBreak(text);
}
