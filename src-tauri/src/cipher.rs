//! Reads the negotiated algorithms out of OpenSSH's own debug log.
//!
//! Sungrazer SSH runs the system `ssh`/`sftp` client, so the cipher a session
//! actually uses is decided by OpenSSH, not by the app. The client writes the
//! outcome of the key exchange to its debug log (`-v -E <file>`); this module
//! turns the relevant lines into one small struct for the status bar.

use serde::Serialize;

/// The algorithms one SSH connection settled on.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CipherInfo {
    /// Symmetric cipher protecting what the operator sends.
    pub client_to_server: String,
    /// Symmetric cipher protecting what the device sends back.
    pub server_to_client: String,
    /// Message authentication code for the client-to-server stream.
    pub client_mac: String,
    /// Message authentication code for the server-to-client stream.
    pub server_mac: String,
    /// Key exchange method (for example `curve25519-sha256`).
    pub kex: String,
    /// Host key algorithm OpenSSH verified before authenticating.
    pub host_key: String,
    /// True when the key exchange is a post-quantum hybrid (ML-KEM or
    /// sntrup761 combined with a classical method).
    pub post_quantum: bool,
    /// True when the host key the server proved signs with ML-DSA.
    pub post_quantum_host_key: bool,
    /// True when either direction uses a cipher or MAC that is no longer
    /// considered safe (CBC mode, 3DES, RC4, MD5, SHA-1, or plaintext).
    pub weak: bool,
}

const CLIENT_TO_SERVER: &str = "kex: client->server cipher: ";
const SERVER_TO_CLIENT: &str = "kex: server->client cipher: ";
const MAC_SEPARATOR: &str = " MAC: ";
const COMPRESSION_SEPARATOR: &str = " compression: ";
const KEX_ALGORITHM: &str = "kex: algorithm: ";
const HOST_KEY_ALGORITHM: &str = "kex: host key algorithm: ";

/// Expand an OpenSSH debug log into the algorithms the connection negotiated.
///
/// Both directions must be present: the client logs them only after the key
/// exchange completes, so a half-written or failed connection yields `None`
/// instead of a misleading partial answer. Later lines win, because a retried
/// connection appends a second key exchange to the same log.
pub fn parse_debug_cipher(log: &str) -> Option<CipherInfo> {
    let (client_to_server, client_mac) = direction(log, CLIENT_TO_SERVER)?;
    let (server_to_client, server_mac) = direction(log, SERVER_TO_CLIENT)?;
    let mut info = CipherInfo {
        client_to_server,
        server_to_client,
        client_mac,
        server_mac,
        kex: last_field(log, KEX_ALGORITHM),
        host_key: last_field(log, HOST_KEY_ALGORITHM),
        post_quantum: false,
        post_quantum_host_key: false,
        weak: false,
    };
    info.post_quantum = crate::post_quantum::is_post_quantum_kex(&info.kex);
    info.post_quantum_host_key = crate::post_quantum::is_post_quantum_host_key(&info.host_key);
    info.weak = info.is_weak();
    Some(info)
}

/// Returns the cipher and MAC from the last line carrying `prefix`.
fn direction(log: &str, prefix: &str) -> Option<(String, String)> {
    let rest = log
        .lines()
        .rev()
        .find_map(|line| line.split(prefix).nth(1))?;
    let (cipher, after_cipher) = rest.split_once(MAC_SEPARATOR)?;
    let mac = after_cipher
        .split(COMPRESSION_SEPARATOR)
        .next()
        .unwrap_or(after_cipher);
    let cipher = cipher.trim();
    if cipher.is_empty() {
        return None;
    }
    Some((cipher.to_owned(), mac.trim().to_owned()))
}

fn last_field(log: &str, prefix: &str) -> String {
    log.lines()
        .rev()
        .find_map(|line| line.split(prefix).nth(1))
        .map(|value| {
            value
                .split(COMPRESSION_SEPARATOR)
                .next()
                .unwrap_or(value)
                .trim()
                .to_owned()
        })
        .unwrap_or_default()
}

impl CipherInfo {
    fn is_weak(&self) -> bool {
        [&self.client_to_server, &self.server_to_client]
            .iter()
            .any(|cipher| weak_cipher(cipher))
            || [&self.client_mac, &self.server_mac]
                .iter()
                .any(|mac| weak_mac(mac))
    }
}

fn weak_cipher(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    ["cbc", "3des", "arcfour", "des-", "none"]
        .iter()
        .any(|weak| name.contains(weak))
}

fn weak_mac(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    // `<implicit>` marks an AEAD cipher that authenticates on its own, which is
    // stronger than a separate MAC rather than weaker.
    name.contains("md5") || name.contains("sha1") || name == "none"
}

#[cfg(test)]
mod tests {
    use super::*;

    // OpenSSH appends a vendor extension to AEAD cipher names. The suffix is
    // written as an escape so each fixture carries the real wire name.
    const CHACHA: &str = "chacha20-poly1305\u{40}openssh.com";
    const AES_GCM: &str = "aes256-gcm\u{40}openssh.com";
    const HMAC_SHA2: &str = "hmac-sha2-256\u{40}openssh.com";

    /// The key-exchange lines a connected session writes to its debug log.
    fn session_log(server: &str, client: &str, mac: &str) -> String {
        let mut log = String::new();
        log.push_str("debug1: Local version string SSH-2.0-OpenSSH_for_Windows_9.5\r\n");
        log.push_str("debug1: kex: algorithm: mlkem768x25519-sha256\r\n");
        log.push_str("debug1: kex: host key algorithm: ssh-ed25519\r\n");
        log.push_str(&format!(
            "debug1: kex: server->client cipher: {server}{sep}{mac} compression: none\r\n",
            sep = MAC_SEPARATOR
        ));
        log.push_str(&format!(
            "debug1: kex: client->server cipher: {client}{sep}{mac} compression: none\r\n",
            sep = MAC_SEPARATOR
        ));
        log
    }

    #[test]
    fn reads_both_directions_and_the_key_exchange() {
        let info = parse_debug_cipher(&session_log(CHACHA, CHACHA, "<implicit>"))
            .expect("a connected session is readable");
        assert_eq!(info.client_to_server, CHACHA);
        assert_eq!(info.server_to_client, CHACHA);
        assert_eq!(info.client_mac, "<implicit>");
        assert_eq!(info.server_mac, "<implicit>");
        assert_eq!(info.kex, "mlkem768x25519-sha256");
        assert_eq!(info.host_key, "ssh-ed25519");
        assert!(info.post_quantum, "ML-KEM with X25519 is a post-quantum hybrid");
        assert!(!info.post_quantum_host_key);
        assert!(!info.weak);
    }

    #[test]
    fn reports_a_separate_mac() {
        let info = parse_debug_cipher(&session_log(AES_GCM, AES_GCM, HMAC_SHA2)).unwrap();
        assert_eq!(info.server_mac, HMAC_SHA2);
        assert_eq!(info.host_key, "ssh-ed25519");
        assert!(!info.weak, "AES-GCM with HMAC-SHA2 is not legacy");
    }

    #[test]
    fn flags_legacy_ciphers_and_macs() {
        let cbc = session_log("aes256-cbc", "aes256-cbc", "hmac-sha1");
        assert!(parse_debug_cipher(&cbc).unwrap().weak);
        let mixed = session_log("aes256-ctr", "3des-cbc", "hmac-sha2-256");
        assert!(parse_debug_cipher(&mixed).unwrap().weak, "3DES is legacy");
        let md5 = session_log("aes256-ctr", "aes256-ctr", "hmac-md5");
        assert!(
            parse_debug_cipher(&md5).unwrap().weak,
            "an MD5 MAC is legacy"
        );
    }

    #[test]
    fn recognises_a_post_quantum_signature_and_sntrup_hybrid() {
        let log = session_log(CHACHA, CHACHA, "<implicit>")
            .replace("mlkem768x25519-sha256", "sntrup761x25519-sha512")
            .replace("ssh-ed25519", "ssh-mldsa44-ed25519");
        let info = parse_debug_cipher(&log).unwrap();
        assert!(info.post_quantum);
        assert!(info.post_quantum_host_key);
    }

    #[test]
    fn waits_for_the_second_direction() {
        let half = "debug1: kex: client->server cipher: aes256-ctr";
        assert!(parse_debug_cipher(half).is_none());
        assert!(parse_debug_cipher("").is_none());
        assert!(parse_debug_cipher("Connection closed by remote host").is_none());
    }

    #[test]
    fn a_retried_connection_reports_the_last_negotiation() {
        let log = session_log("aes128-ctr", "aes128-ctr", "hmac-sha1")
            + &session_log(CHACHA, CHACHA, "<implicit>");
        let info = parse_debug_cipher(&log).unwrap();
        assert_eq!(info.client_to_server, CHACHA);
        assert!(!info.weak, "only the last negotiation counts");
    }
}
