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

const EXTENSION_SUFFIX = "@openssh.com";

/**
 * OpenSSH reports algorithm names in their wire form, such as
 * `[EMAIL]` or `aes256-ctr`. Drop the extension suffix and
 * case the parts the way vendor documentation writes them.
 */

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

/** The MAC digest, or an empty string when the cipher authenticates itself. */
function macDigest(cipher: SessionCipher): string {
  const client = cipher.clientMac.trim();
  const server = cipher.serverMac.trim();
  const mac = client === server ? client : `${client} / ${server}`;
  if (!mac || mac === "<implicit>") return "";
  // hmac-sha2-256-etm becomes SHA2-256-ETM; the HMAC wrapper adds nothing.
  return cipherName(mac).replace(/^HMAC-/, "");
}

/** SHA named inside a key-exchange algorithm, such as curve25519-sha256. */
function hashFromKeyExchange(kex: string): string {
  const wire = kex.toLowerCase();
  // ECDH names carry the curve, not the hash: RFC 5656 pairs them.
  if (wire.includes("nistp521")) return "SHA2-512";
  if (wire.includes("nistp384")) return "SHA2-384";
  if (wire.includes("nistp256")) return "SHA2-256";
  if (wire.includes("sha512")) return "SHA2-512";
  if (wire.includes("sha384")) return "SHA2-384";
  if (wire.includes("sha256")) return "SHA2-256";
  if (wire.includes("sha1")) return "SHA1";
  return "";
}

/**
 * The SHA protecting the session: the per-packet MAC digest when the connection
 * negotiates one, otherwise the hash of the key exchange, because an AEAD
 * cipher authenticates its packets itself and has no separate MAC.
 */
function hashAlgorithm(cipher: SessionCipher): string {
  return macDigest(cipher) || hashFromKeyExchange(cipher.kex) || "AEAD";
}

/** What actually authenticates the packets, for the tooltip. */
function authentication(cipher: SessionCipher): string {
  const mac = macDigest(cipher);
  if (mac) return mac;
  const wire = cipher.clientToServer.toLowerCase();
  if (wire.includes("poly1305")) return "Poly1305 inside the cipher";
  if (wire.includes("gcm")) return "GHASH inside the cipher";
  return "AEAD";
}

function sshDetail(cipher: SessionCipher): string {
  const forward = cipherName(cipher.clientToServer);
  const reverse = cipherName(cipher.serverToClient);
  const lines = [
    forward === reverse
      ? `Encryption: ${forward}`
      : `Encryption: ${forward} client to server, ${reverse} server to client`,
    `Authentication: ${authentication(cipher)}`,
  ];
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
    return {
      label: hashAlgorithm(cipher),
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
