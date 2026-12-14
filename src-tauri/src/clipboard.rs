//! Reading the operating-system clipboard from the backend.
//!
//! The Windows webview serves Shift+Insert from its own accelerator table,
//! which can paste into the terminal without exposing the text on the DOM paste
//! event. Reading the clipboard here keeps the multiline paste confirmation
//! working no matter how the webview delivered the paste, and it does not
//! depend on the webview's focus or clipboard permissions.

/// Read the clipboard's text content, or an empty string when it holds no text.
#[tauri::command]
pub(crate) fn read_clipboard_text() -> Result<String, String> {
    read_text()
}

#[cfg(windows)]
fn read_text() -> Result<String, String> {
    use windows_sys::Win32::Foundation::HGLOBAL;
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
    };
    // CF_UNICODETEXT = 13 (Win32 clipboard format id).
    const CF_UNICODETEXT: u32 = 13;
    use windows_sys::Win32::System::Memory::{GlobalLock, GlobalUnlock};

    // SAFETY: every handle is only used inside the clipboard lock, GlobalLock
    // has a matching GlobalUnlock, and the clipboard is always closed.
    unsafe {
        if IsClipboardFormatAvailable(CF_UNICODETEXT) == 0 {
            return Ok(String::new());
        }
        if OpenClipboard(std::ptr::null_mut()) == 0 {
            return Err("The clipboard is in use by another application.".to_string());
        }
        let text = (|| {
            let handle = GetClipboardData(CF_UNICODETEXT);
            if handle.is_null() {
                return Ok(String::new());
            }
            let handle = handle as HGLOBAL;
            let pointer = GlobalLock(handle) as *const u16;
            if pointer.is_null() {
                return Err("Could not read the clipboard.".to_string());
            }
            let mut length = 0usize;
            while *pointer.add(length) != 0 {
                length += 1;
            }
            let wide = std::slice::from_raw_parts(pointer, length);
            GlobalUnlock(handle);
            Ok(String::from_utf16_lossy(wide))
        })();
        CloseClipboard();
        text
    }
}

#[cfg(not(windows))]
fn read_text() -> Result<String, String> {
    Err("Reading the clipboard is not supported on this platform.".to_string())
}
