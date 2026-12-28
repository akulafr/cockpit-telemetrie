//! Parse a single /showlocation reading in metres, without retaining its source.
use std::sync::Mutex;
use std::time::{Duration, Instant};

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

/// Dernier changement du presse-papiers. Une planète tourne d'un degré en moins de 30 secondes : la position ne vaut
/// qu'à l'heure de sa copie, pas à celle du clic. Seul un compteur de Windows est relevé, jamais le contenu.
static CHANGED: Mutex<Option<(u32, Option<Instant>)>> = Mutex::new(None);

fn note(seq: u32, now: Instant) -> Option<Instant> {
    let mut last = CHANGED.lock().unwrap_or_else(|e| e.into_inner());
    match *last {
        Some((s, at)) if s == seq => at,
        // Premier passage : la copie date d'avant l'app, son heure est inconnue.
        None => { *last = Some((seq, None)); None }
        Some(_) => { *last = Some((seq, Some(now))); Some(now) }
    }
}

#[cfg(windows)]
fn sequence() -> u32 {
    // SAFETY: no arguments, no preconditions.
    unsafe { windows::Win32::System::DataExchange::GetClipboardSequenceNumber() }
}
#[cfg(not(windows))]
fn sequence() -> u32 {
    0
}

/// Relève le compteur quatre fois par seconde, pendant toute la vie de l'app.
pub fn watch() {
    note(sequence(), Instant::now());
    std::thread::spawn(|| loop {
        std::thread::sleep(Duration::from_millis(250));
        note(sequence(), Instant::now());
    });
}

/// Résultat d'une lecture du presse-papiers, en mètres dans le repère du système.
#[derive(serde::Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum Reading {
    /// `age_ms` : temps écoulé depuis la copie, ou rien si elle date d'avant l'app.
    Ok { metres: [f64; 3], age_ms: Option<u64> },
    /// Vide, pas du texte, ou un autre texte.
    NoPosition,
    /// Une autre app tient le presse-papiers.
    Busy,
}

pub fn read() -> Reading {
    let seq = sequence();
    let copied = note(seq, Instant::now());
    let text = clipboard_text();
    if sequence() != seq {
        return Reading::Busy; // nouvelle copie pendant la lecture : son texte aurait l'heure de l'ancienne
    }
    match text {
        Err(()) => Reading::Busy,
        Ok(text) => match text.as_deref().and_then(parse) {
            Some(metres) => Reading::Ok { metres, age_ms: copied.map(|at| at.elapsed().as_millis() as u64) },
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
    use super::{note, parse};
    use std::time::Instant;

    #[test]
    fn copy_time() {
        let now = Instant::now();
        assert_eq!(note(7, now), None); // copié avant l'app
        assert_eq!(note(7, now), None);
        assert_eq!(note(8, now), Some(now));
        assert_eq!(note(8, Instant::now()), Some(now));
    }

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
