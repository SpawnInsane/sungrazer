use serde::Deserialize;
use std::io::Write;
use std::process::Command;
use tauri_plugin_dialog::DialogExt;
use tempfile::{Builder, NamedTempFile};

/// How long a printed transcript stays on disk after the viewer opens it.
const PRINTABLE_LIFETIME: std::time::Duration = std::time::Duration::from_secs(600);

fn escape_html(text: &str) -> String {
    let mut output = String::with_capacity(text.len());
    for ch in text.chars() {
        match ch {
            '&' => output.push_str("&amp;"),
            '<' => output.push_str("&lt;"),
            '>' => output.push_str("&gt;"),
            '"' => output.push_str("&quot;"),
            _ => output.push(ch),
        }
    }
    output
}

fn printable_html(text: &str) -> String {
    format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>Switchyard transcript</title>\
         <style>body{{margin:24px;font:12px/1.45 ui-monospace,Consolas,monospace}}\
         pre{{white-space:pre-wrap;word-break:break-word}}</style></head>\
         <body><h1 style=\"font:600 16px system-ui\">Switchyard transcript</h1>\
         <pre>{}</pre></body></html>",
        escape_html(text)
    )
}

/// Write the printable page to a private temporary file.
///
/// `tempfile` creates the file with an owner-only mode on Unix and inherits the
/// per-user temporary directory's access control on Windows, so another local
/// account cannot read the transcript while it waits for the viewer.
fn write_printable_page(text: &str) -> Result<NamedTempFile, String> {
    let mut page = Builder::new()
        .prefix("switchyard-transcript-")
        .suffix(".html")
        .tempfile_in(std::env::temp_dir())
        .map_err(|err| format!("Could not write the printable transcript: {err}"))?;
    page.write_all(printable_html(text).as_bytes())
        .and_then(|()| page.flush())
        .map_err(|err| format!("Could not write the printable transcript: {err}"))?;
    Ok(page)
}

/// Write the transcript to a printable page and hand it to the OS viewer.
#[tauri::command]
pub async fn open_printable(text: String) -> Result<bool, String> {
    if text.len() > 20 * 1024 * 1024 {
        return Err("This transcript exceeds 20 MB. Save it instead.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let page = write_printable_page(&text)?;
        let path = page.path().to_path_buf();
        #[cfg(windows)]
        let opened = Command::new("cmd")
            .arg("/C")
            .arg("start")
            .arg("")
            .arg(&path)
            .spawn();
        #[cfg(target_os = "macos")]
        let opened = Command::new("open").arg(&path).spawn();
        #[cfg(all(unix, not(target_os = "macos")))]
        let opened = Command::new("xdg-open").arg(&path).spawn();
        opened.map_err(|err| format!("Could not open the printable transcript: {err}"))?;
        // The page is deleted when its handle drops, so keep it until the
        // viewer has had time to read it, then remove it.
        std::thread::spawn(move || {
            std::thread::sleep(PRINTABLE_LIFETIME);
            drop(page);
        });
        Ok(true)
    })
    .await
    .map_err(|_| "Could not prepare the printable transcript.".to_string())?
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExportKind {
    Profiles,
    Commands,
    Transcript,
    Notes,
}

#[tauri::command]
pub async fn save_text(
    app: tauri::AppHandle,
    kind: ExportKind,
    text: String,
) -> Result<bool, String> {
    if text.len() > 20 * 1024 * 1024 {
        return Err("This export exceeds 20 MB. Try exporting a smaller selection.".into());
    }
    let (filename, label, extension) = match kind {
        ExportKind::Profiles => ("switchyard-devices.json", "Device backup", "json"),
        ExportKind::Commands => ("switchyard-commands.json", "Command backup", "json"),
        ExportKind::Transcript => ("switchyard-transcript.txt", "Text transcript", "txt"),
        ExportKind::Notes => ("switchyard-notes.txt", "Text file", "txt"),
    };
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = app
            .dialog()
            .file()
            .set_title(label)
            .set_file_name(filename)
            .add_filter(label, &[extension])
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let path = path.into_path().map_err(|err| err.to_string())?;
        let parent = path
            .parent()
            .ok_or("Select a local folder for this export.")?;
        let mut output = NamedTempFile::new_in(parent).map_err(|err| err.to_string())?;
        output
            .write_all(text.as_bytes())
            .map_err(|err| err.to_string())?;
        output.persist(path).map_err(|err| err.to_string())?;
        Ok(true)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn printable_pages_are_written_to_a_private_file() {
        let page = write_printable_page("show version").unwrap();
        let name = page
            .path()
            .file_name()
            .unwrap()
            .to_string_lossy()
            .into_owned();
        assert!(name.starts_with("switchyard-transcript-"));
        let html = std::fs::read_to_string(page.path()).unwrap();
        assert!(html.contains("show version"));
        assert_eq!(page.path().extension().unwrap(), "html");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(page.path()).unwrap().permissions().mode();
            assert_eq!(mode & 0o077, 0, "the transcript must stay owner-only");
        }
    }

    #[test]
    fn printable_pages_escape_markup_from_terminal_output() {
        let html = printable_html("<script>alert('x')</script> & \"quoted\"");
        assert!(html.contains("&lt;script&gt;alert('x')&lt;/script&gt; &amp; &quot;quoted&quot;"));
        assert!(!html.contains("<script>"));
        assert!(html.starts_with("<!doctype html>"));
    }
}
