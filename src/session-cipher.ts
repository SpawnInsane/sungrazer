import type { SessionCipher, SessionKind } from "./desktop";

export interface CipherDisplay {
  /** Short name for the status bar chip. */
  label: string;
  /** Tooltip with every algorithm the connection negotiated. */
  detail: string;
  /** `none` means the transport is not encrypted at all. */
  state: "secure" | "weak" | "none";
}

const TOKEN_LABELS: Record<string, string> = {
  aes128: "AES-128",
  aes192: "AES-192",
  aes256: "AES-256",
  "3des": "3DES",
  des: "DES",
  chacha20: "ChaCha20",
  poly1305: "Poly1305",
  ctr: "CTR",
  cbc: "CBC",
  gcm: "GCM",
  hmac: "HMAC",
  umac: "UMAC",
  sha1: "SHA1",
  sha2: "SHA2",
  md5: "MD5",
  etm: "ETM",
  enc: "ENC",
  none: "None",
  implicit: "AEAD",
};

/**
 * OpenSSH reports algorithm names in their wire form, such as
 * `[EMAIL]` or `aes256-ctr`. Drop the extension suffix and
 * case the parts the way vendor documentation writes them.
 */
const EXTENSION_SUFFIX = "@openssh.com";

export function cipherName(value: string): string {
  const trimmed = value.trim();
  const name = trimmed.endsWith(EXTENSION_SUFFIX)
    ? trimmed.slice(0, -EXTENSION_SUFFIX.length)
    : trimmed;
  if (!name) return "Unknown";
  if (name === "<implicit>") return "AEAD";
  return name
    .split("-")
    .map((token) => TOKEN_LABELS[token.toLowerCase()] ?? token.toUpperCase())
    .join("-");
}

function macName(value: string): string {
  return cipherName(value);
}

function sshDetail(cipher: SessionCipher): string {
  const lines = [
    `Client → server: ${cipherName(cipher.clientToServer)}`,
  ];
  if (cipher.clientMac) lines.push(`  MAC: ${macName(cipher.clientMac)}`);
  lines.push(`Server → client: ${cipherName(cipher.serverToClient)}`);
  if (cipher.serverMac) lines.push(`  MAC: ${macName(cipher.serverMac)}`);
  if (cipher.kex) lines.push(`Key exchange: ${cipherName(cipher.kex)}`);
  if (cipher.hostKey) lines.push(`Host key: ${cipherName(cipher.hostKey)}`);
  return lines.join("\n");
}

/**
 * Describe how the active session is protected. SSH and SFTP report what
 * OpenSSH actually negotiated; the plain-text transports say so plainly;
 * a local shell has no network transport to describe, so it reports nothing.
 */
export function describeCipher(kind: SessionKind, cipher: SessionCipher | null): CipherDisplay | null {
  if (kind === "ssh" || kind === "sftp") {
    if (!cipher) return null;
    const forward = cipherName(cipher.clientToServer);
    const reverse = cipherName(cipher.serverToClient);
    return {
      label: forward === reverse ? forward : `${forward} / ${reverse}`,
      detail: sshDetail(cipher),
      state: cipher.weak ? "weak" : "secure",
    };
  }
  if (kind === "telnet") {
    return {
      label: "Unencrypted",
      detail: "Telnet sends everything you type and everything the device prints in clear text. Use SSH when the device supports it.",
      state: "none",
    };
  }
  if (kind === "raw") {
    return {
      label: "Unencrypted",
      detail: "A raw TCP session has no encryption. Use SSH when the device supports it.",
      state: "none",
    };
  }
  if (kind === "serial") {
    return {
      label: "Unencrypted",
      detail: "A serial console connection has no encryption.",
      state: "none",
    };
  }
  return null;
}
