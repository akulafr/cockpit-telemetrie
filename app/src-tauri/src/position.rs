//! Parse a single /showlocation reading in metres, without retaining its source.
fn decimal(token: &str) -> Option<f64> {
    let digits = token.strip_prefix('-').unwrap_or(token);
    let valid = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    match digits.split_once('.') {
        Some((whole, fraction)) if valid(whole) && valid(fraction) => (),
        None if valid(digits) => (),
        _ => return None,
    }
    token.parse::<f64>().ok().filter(|v| v.is_finite())
}

pub fn parse(text: &str) -> Option<[f64; 3]> {
    if text.len() > 256 {
        return None;
    }
    let line = text.trim_matches(|c| matches!(c, ' ' | '\r' | '\n'));
    let rest = line.strip_prefix("Coordinates: x:")?;
    let (x, rest) = rest.split_once(" y:")?;
    let (y, z) = rest.split_once(" z:")?;
    Some([decimal(x)?, decimal(y)?, decimal(z)?])
}

/// Résultat d'une lecture du presse-papiers, en mètres dans le repère du système.
#[derive(serde::Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum Reading {
    Ok { metres: [f64; 3] },
    /// Vide, pas du texte, ou un autre texte.
    NoPosition,
    /// Une autre app tient le presse-papiers.
    Busy,
}

pub fn read() -> Reading {
    match clipboard_text() {
        Err(()) => Reading::Busy,
        Ok(text) => match text.as_deref().and_then(parse) {
            Some(metres) => Reading::Ok { metres },
            None => Reading::NoPosition,
        },
    }
}

/// Texte du presse-papiers, ou `None` s'il n'y en a pas ou s'il est trop long pour être une position.
#[cfg(windows)]
fn clipboard_text() -> Result<Option<String>, ()> {
    use windows::Win32::Foundation::HGLOBAL;
    use windows::Win32::System::DataExchange::{CloseClipboard, GetClipboardData, OpenClipboard};
    use windows::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
    const CF_UNICODETEXT: u32 = 13;

    struct Open;
    impl Drop for Open {
        fn drop(&mut self) {
            // SAFETY: only built after a successful OpenClipboard on this thread.
            let _ = unsafe { CloseClipboard() };
        }
    }
    // SAFETY: the clipboard stays open (`_open`) while its memory is read; the read is bounded by GlobalSize.
    unsafe {
        OpenClipboard(None).map_err(|_| ())?;
        let _open = Open;
        let Ok(handle) = GetClipboardData(CF_UNICODETEXT) else { return Ok(None) };
        let memory = HGLOBAL(handle.0);
        let units = GlobalSize(memory) / 2;
        // Windows peut réserver un peu plus que le texte : la vraie longueur est vérifiée par `parse`.
        if units == 0 || units > 4096 {
            return Ok(None);
        }
        let start = GlobalLock(memory) as *const u16;
        if start.is_null() {
            return Ok(None);
        }
        let all = std::slice::from_raw_parts(start, units);
        let text = String::from_utf16(all.split(|&u| u == 0).next().unwrap_or_default()).ok();
        let _ = GlobalUnlock(memory);
        Ok(text)
    }
}

#[cfg(not(windows))]
fn clipboard_text() -> Result<Option<String>, ()> {
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::parse;

    #[test]
    fn readings() {
        assert_eq!(
            parse(" Coordinates: x:40472700928.320930 y:-25806231422.853703 z:42669.127894\r\n"),
            Some([40472700928.320930, -25806231422.853703, 42669.127894])
        );
        assert_eq!(parse("Coordinates: x:0 y:-1 z:2"), Some([0., -1., 2.]));
    }

    #[test]
    fn reject_other_content() {
        for s in [
            "", "x:1 y:2 z:3", "Coordinates: y:2 x:1 z:3",
            "Coordinates: x:1 y:2", "Coordinates: x:1 y:2 z:3 w:4",
            "Coordinates: x:1\ny:2 z:3", "aCoordinates: x:1 y:2 z:3",
        ] {
            assert!(parse(s).is_none());
        }
        for bad in ["", "+1", ".", ".1", "1.", "1.2.3", "1e9", "NaN", "-inf", "1,5", "1\0"] {
            assert!(parse(&format!("Coordinates: x:1 y:2 z:{bad}")).is_none());
        }
        assert!(parse(&format!("{}Coordinates: x:1 y:2 z:3", " ".repeat(256))).is_none());
    }
}
