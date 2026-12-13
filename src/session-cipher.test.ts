import { describe, expect, it } from "vitest";
import { cipherName, describeCipher, describeKeyExchange } from "./session-cipher";
import type { SessionCipher, SshCapabilities } from "./desktop";

const EXT = String.fromCharCode(64) + "openssh.com";

function negotiated(overrides: Partial<SessionCipher> = {}): SessionCipher {
  return {
    clientToServer: `chacha20-poly1305${EXT}`,
    serverToClient: `chacha20-poly1305${EXT}`,
    clientMac: "<implicit>",
    serverMac: "<implicit>",
    kex: "mlkem768x25519-sha256",
    hostKey: "ssh-ed25519",
    weak: false,
    postQuantum: false,
    postQuantumHostKey: false,
    ...overrides,
  };
}

describe("cipher names", () => {
  it("drops the OpenSSH extension suffix and names the parts", () => {
    expect(cipherName(`chacha20-poly1305${EXT}`)).toBe("ChaCha20-Poly1305");
    expect(cipherName(`aes256-gcm${EXT}`)).toBe("AES-256-GCM");
    expect(cipherName("aes256-ctr")).toBe("AES-256-CTR");
    expect(cipherName("3des-cbc")).toBe("3DES-CBC");
  });

  it("describes an AEAD without a separate MAC", () => {
    expect(cipherName("<implicit>")).toBe("AEAD");
  });

  it("keeps unknown names readable", () => {
    expect(cipherName("experimental-xyz")).toBe("EXPERIMENTAL-XYZ");
    expect(cipherName("")).toBe("Unknown");
  });
});

describe("status bar encryption summary", () => {
  it("waits for OpenSSH before naming an SSH cipher", () => {
    expect(describeCipher("ssh", null)).toBeNull();
  });

  it("names the key-exchange SHA when the cipher authenticates itself", () => {
    const summary = describeCipher("ssh", negotiated({ postQuantum: true }));
    expect(summary).not.toBeNull();
    expect(summary!.label).toBe("PQ \u00b7 SHA2-256");
    expect(summary!.state).toBe("secure");
    expect(summary!.postQuantum).toBe(true);
    expect(summary!.detail).toContain("Encryption: ChaCha20-Poly1305");
    expect(summary!.detail).toContain("Authentication: Poly1305 inside the cipher");
    expect(summary!.detail).toContain("Key exchange: ML-KEM-768/X25519-SHA2-256 (post-quantum hybrid)");
    expect(summary!.detail).toContain("Host key: SSH-ED25519");
  });

  it("names a MAC digest and spells out both cipher directions on hover", () => {
    const summary = describeCipher(
      "sftp",
      negotiated({
        clientToServer: "aes256-ctr",
        serverToClient: "aes128-ctr",
        clientMac: "hmac-sha2-256",
        serverMac: "hmac-sha2-256",
        postQuantum: false,
      }),
    );
    expect(summary!.label).toBe("SHA2-256");
    expect(summary!.state).toBe("secure");
    expect(summary!.detail).toContain(
      "Encryption: AES-256-CTR client to server, AES-128-CTR server to client",
    );
    expect(summary!.detail).toContain("Authentication: SHA2-256");
  });

  it("still names the AEAD authenticator in the tooltip", () => {
    const summary = describeCipher(
      "ssh",
      negotiated({
        clientToServer: "aes256-gcm",
        serverToClient: "aes256-gcm",
        kex: "ecdh-sha2-nistp384",
        postQuantum: false,
      }),
    );
    expect(summary!.label).toBe("SHA2-384");
    expect(summary!.detail).toContain("Encryption: AES-256-GCM");
    expect(summary!.detail).toContain("Authentication: GHASH inside the cipher");
  });

  it("shows SHA2-256 for a ChaCha20 session negotiated with curve25519-sha256", () => {
    const summary = describeCipher(
      "ssh",
      negotiated({ kex: "curve25519-sha256", hostKey: "ssh-ed25519" }),
    );
    expect(summary!.label).toBe("SHA2-256");
    expect(summary!.detail).toContain("Encryption: ChaCha20-Poly1305");
    expect(summary!.detail).toContain("Key exchange: Curve25519-SHA2-256");
  });

  it("reads a SHA-512 key exchange", () => {
    const summary = describeCipher(
      "ssh",
      negotiated({ kex: "sntrup761x25519-sha512" }),
    );
    expect(summary!.label).toBe("SHA2-512");
  });

  it("marks a legacy session as weak instead of secure", () => {
    const summary = describeCipher(
      "ssh",
      negotiated({
        clientToServer: "aes256-cbc",
        serverToClient: "aes256-cbc",
        clientMac: "hmac-sha1",
        serverMac: "hmac-sha1",
        weak: true,
        postQuantum: false,
      }),
    );
    expect(summary!.state).toBe("weak");
    expect(summary!.label).toBe("SHA1");
    expect(summary!.detail).toContain("Encryption: AES-256-CBC");
  });

  it("names a post-quantum host key and a classical key exchange separately", () => {
    const summary = describeCipher(
      "ssh",
      negotiated({
        kex: "curve25519-sha256",
        hostKey: "ssh-mldsa44-ed25519",
        postQuantum: false,
        postQuantumHostKey: true,
      }),
    );
    expect(summary!.label).toBe("SHA2-256");
    expect(summary!.detail).toContain("Key exchange: Curve25519-SHA2-256");
    expect(summary!.detail).not.toContain("post-quantum hybrid");
    expect(summary!.detail).toContain("Host key: SSH-ML-DSA-44-ED25519 (post-quantum)");
  });

  it("says plainly that the plain-text transports are not encrypted", () => {
    for (const kind of ["telnet", "raw", "serial"] as const) {
      const summary = describeCipher(kind, null);
      expect(summary).not.toBeNull();
      expect(summary!.label).toBe("Unencrypted");
      expect(summary!.state).toBe("none");
    }
  });

  it("reports nothing for a local shell, which has no network transport", () => {
    expect(describeCipher("local", null)).toBeNull();
  });
});

function capabilities(overrides: Partial<SshCapabilities> = {}): SshCapabilities {
  return {
    version: "10.6p1",
    kex: ["mlkem768x25519-sha256", "curve25519-sha256"],
    hostKeyAlgorithms: ["ssh-mldsa44-ed25519", "ssh-ed25519"],
    postQuantumKex: ["mlkem768x25519-sha256"],
    postQuantumHostKeys: ["ssh-mldsa44-ed25519"],
    ...overrides,
  };
}

describe("key exchange hint", () => {
  it("names the post-quantum methods the client supports", () => {
    const hint = describeKeyExchange(capabilities());
    expect(hint.offered).toBe(true);
    expect(hint.text).toContain("OpenSSH 10.6p1 supports mlkem768x25519-sha256");
  });

  it("explains how to enable post-quantum key exchange on an older client", () => {
    const hint = describeKeyExchange(capabilities({ version: "9.5p2", postQuantumKex: [], postQuantumHostKeys: [] }));
    expect(hint.offered).toBe(false);
    expect(hint.text).toContain("OpenSSH 9.5p2 offers no post-quantum key exchange");
    expect(hint.text).toContain("9.9");
  });

  it("reports that the browser build cannot inspect OpenSSH", () => {
    const hint = describeKeyExchange(null);
    expect(hint.offered).toBe(false);
    expect(hint.text).toContain("desktop app");
  });
});
