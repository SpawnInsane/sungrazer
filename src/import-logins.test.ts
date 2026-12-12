import { describe, expect, it } from "vitest";
import { importLogins } from "./import-logins";

interface Login {
  key: string;
  secret: string;
  /** The passphrase this login's password is locked with; "" means unlocked. */
  needs: string;
}

/** A stand-in credential store: stores the logins a passphrase can decrypt. */
const storeWith = (calls: { passphrase: string; count: number }[], stored: string[]) => ({
  store: async (passphrase: string, batch: Login[]) => {
    calls.push({ passphrase, count: batch.length });
    const ids = batch.map((login) => {
      if (login.needs && login.needs !== passphrase) return null;
      stored.push(login.key);
      return `id:${login.key}`;
    });
    return { ids, locked: ids.filter((id) => id === null).length };
  },
});

const logins: Login[] = [
  { key: "a", secret: "x", needs: "" },
  { key: "b", secret: "", needs: "" },
  { key: "c", secret: "x", needs: "" },
];

describe("saved login import", () => {
  it("stores the logins that carry a password and skips the rest", async () => {
    const calls: { passphrase: string; count: number }[] = [];
    const stored: string[] = [];
    const advances: [number, number][] = [];
    const ids = await importLogins(logins, {
      ...storeWith(calls, stored),
      ask: async () => null,
      onAdvance: (done, total) => advances.push([done, total]),
    });
    expect(calls).toEqual([{ passphrase: "", count: 2 }]);
    expect(stored).toEqual(["a", "c"]);
    expect(ids).toEqual(["id:a", null, "id:c"]);
    expect(advances).toEqual([[2, 2]]);
  });

  it("walks a long export in batches and reports each batch", async () => {
    const many: Login[] = Array.from({ length: 25 }, (_value, index) => ({ key: `${index}`, secret: "x", needs: "" }));
    const calls: { passphrase: string; count: number }[] = [];
    const stored: string[] = [];
    const advances: [number, number][] = [];
    const ids = await importLogins(many, {
      batchSize: 10,
      ...storeWith(calls, stored),
      ask: async () => null,
      onAdvance: (done, total) => advances.push([done, total]),
    });
    expect(calls.map((call) => call.count)).toEqual([10, 10, 5]);
    expect(advances).toEqual([[10, 25], [20, 25], [25, 25]]);
    expect(ids).toHaveLength(25);
    expect(ids.every((id) => id !== null)).toBe(true);
    expect(stored).toHaveLength(25);
  });

  it("asks for the passphrase once and retries only the locked logins", async () => {
    const locked: Login[] = [
      { key: "open", secret: "x", needs: "" },
      { key: "a", secret: "x", needs: "pw" },
      { key: "b", secret: "x", needs: "pw" },
    ];
    const calls: { passphrase: string; count: number }[] = [];
    const stored: string[] = [];
    const asked: [number, boolean][] = [];
    const waited: number[] = [];
    const ids = await importLogins(locked, {
      batchSize: 10,
      ...storeWith(calls, stored),
      ask: async (count, wrong) => {
        asked.push([count, wrong]);
        return "pw";
      },
      onWait: () => waited.push(1),
    });
    // First pass tries everything with no passphrase, the retry carries only the two locked logins.
    expect(calls).toEqual([{ passphrase: "", count: 3 }, { passphrase: "pw", count: 2 }]);
    expect(asked).toEqual([[2, false]]);
    expect(waited).toHaveLength(1);
    expect(ids).toEqual(["id:open", "id:a", "id:b"]);
  });

  it("asks again when the first passphrase did not unlock everything", async () => {
    const locked: Login[] = [{ key: "a", secret: "x", needs: "pw" }];
    const replies = ["wrong", "pw"];
    const asked: [number, boolean][] = [];
    const calls: { passphrase: string; count: number }[] = [];
    const stored: string[] = [];
    const ids = await importLogins(locked, {
      ...storeWith(calls, stored),
      ask: async (count, wrong) => {
        asked.push([count, wrong]);
        return replies.shift() ?? null;
      },
    });
    expect(asked).toEqual([[1, false], [1, true]]);
    expect(calls.map((call) => call.passphrase)).toEqual(["", "wrong", "pw"]);
    expect(ids).toEqual(["id:a"]);
  });

  it("imports the devices without the passwords when the passphrase is skipped", async () => {
    const locked: Login[] = [
      { key: "a", secret: "x", needs: "pw" },
      { key: "b", secret: "x", needs: "pw" },
    ];
    const calls: { passphrase: string; count: number }[] = [];
    const ids = await importLogins(locked, {
      ...storeWith(calls, []),
      ask: async () => null,
    });
    expect(calls).toHaveLength(1);
    expect(ids).toEqual([null, null]);
  });

  it("does nothing when no login carries a password", async () => {
    const calls: { passphrase: string; count: number }[] = [];
    const ids = await importLogins(
      [{ key: "a", secret: "", needs: "" }],
      { ...storeWith(calls, []), ask: async () => null },
    );
    expect(calls).toHaveLength(0);
    expect(ids).toEqual([null]);
  });
});
