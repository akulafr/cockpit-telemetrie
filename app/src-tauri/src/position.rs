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
