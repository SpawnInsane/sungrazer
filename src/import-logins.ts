/**
 * Import saved logins in batches.
 *
 * Each login is one write to the operating-system credential store, so an export
 * with a lot of saved passwords spends most of its time there. Batching that
 * work gives the caller a progress figure per batch, and it lets the passphrase
 * prompt appear as soon as the first batch reports a password it could not
 * decrypt instead of after the whole export.
 */

export interface LoginStoreResult {
  /** One entry per submitted login: the stored login's id, or null. */
  ids: (string | null)[];
  /** Submitted logins whose password needs the configuration passphrase. */
  locked: number;
}

export interface LoginImportOptions<L> {
  /** Logins per store call. */
  batchSize?: number;
  /** Write one batch, reporting the ids it stored and how many stayed locked. */
  store: (passphrase: string, logins: L[]) => Promise<LoginStoreResult>;
  /** Ask for the export's configuration passphrase; null imports without it. */
  ask: (locked: number, wrong: boolean) => Promise<string | null>;
  /** Progress across every login that carries a password. */
  onAdvance?: (done: number, total: number) => void;
  /** Called just before the passphrase prompt opens. */
  onWait?: () => void;
}

/**
 * Returns one entry per login: the vault id it was stored as, or null when it
 * could not be stored. Only logins that carry a password are sent, and only the
 * ones the passphrase could not unlock are retried, so no password is decrypted
 * twice.
 */
export async function importLogins<L extends { secret: string }>(
  logins: L[],
  options: LoginImportOptions<L>,
): Promise<(string | null)[]> {
  const { batchSize = 10, store, ask, onAdvance, onWait } = options;
  const ids: (string | null)[] = logins.map(() => null);
  const total = logins.filter((login) => login.secret).length;
  let pending = logins.flatMap((login, index) => (login.secret ? [index] : []));
  let advanced = 0;
  let passphrase = "";
  let wrong = false;
  while (pending.length) {
    let locked = 0;
    const unresolved: number[] = [];
    for (let offset = 0; offset < pending.length; offset += batchSize) {
      const batch = pending.slice(offset, offset + batchSize);
      const result = await store(passphrase, batch.map((index) => logins[index]));
      batch.forEach((index, slot) => {
        ids[index] = result.ids[slot] ?? null;
        if (!ids[index]) unresolved.push(index);
      });
      locked += result.locked;
      advanced += batch.length;
      onAdvance?.(Math.min(advanced, total), total);
    }
    if (!locked) break;
    onWait?.();
    const entered = await ask(locked, wrong);
    if (entered === null) break;
    passphrase = entered;
    wrong = true;
    pending = unresolved;
  }
  return ids;
}
