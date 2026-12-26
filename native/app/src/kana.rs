// SPDX-License-Identifier: GPL-3.0-only
//! A name in katakana, for a disc: `core/kana.ts` in Rust. Latin words are
//! sounded out, anything else is kept.
const VOWELS: &str = "aiueo";
#[rustfmt::skip]
const ROWS: [(&str, [&str; 6]); 24] = [
    ("k", ["カ", "キ", "ク", "ケ", "コ", "ク"]),
    ("g", ["ガ", "ギ", "グ", "ゲ", "ゴ", "グ"]),
    ("s", ["サ", "シ", "ス", "セ", "ソ", "ス"]),
    ("z", ["ザ", "ジ", "ズ", "ゼ", "ゾ", "ズ"]),
    ("t", ["タ", "ティ", "トゥ", "テ", "ト", "ト"]),
    ("d", ["ダ", "ディ", "ドゥ", "デ", "ド", "ド"]),
    ("n", ["ナ", "ニ", "ヌ", "ネ", "ノ", "ン"]),
    ("h", ["ハ", "ヒ", "フ", "ヘ", "ホ", ""]),
    ("b", ["バ", "ビ", "ブ", "ベ", "ボ", "ブ"]),
    ("p", ["パ", "ピ", "プ", "ペ", "ポ", "プ"]),
    ("m", ["マ", "ミ", "ム", "メ", "モ", "ム"]),
    ("y", ["ヤ", "イ", "ユ", "イェ", "ヨ", "イ"]),
    ("r", ["ラ", "リ", "ル", "レ", "ロ", "ル"]),
    ("l", ["ラ", "リ", "ル", "レ", "ロ", "ル"]),
    ("w", ["ワ", "ウィ", "ウ", "ウェ", "ウォ", "ウ"]),
    ("f", ["ファ", "フィ", "フ", "フェ", "フォ", "フ"]),
    ("v", ["ヴァ", "ヴィ", "ヴ", "ヴェ", "ヴォ", "ヴ"]),
    ("j", ["ジャ", "ジ", "ジュ", "ジェ", "ジョ", "ジ"]),
    ("sh", ["シャ", "シ", "シュ", "シェ", "ショ", "シュ"]),
    ("ch", ["チャ", "チ", "チュ", "チェ", "チョ", "チ"]),
    ("th", ["サ", "シ", "ス", "セ", "ソ", "ス"]),
    ("ph", ["ファ", "フィ", "フ", "フェ", "フォ", "フ"]),
    ("x", ["クサ", "クシ", "クス", "クセ", "クソ", "クス"]),
    ("q", ["クア", "キ", "ク", "ケ", "コ", "ク"]),
];
const ALONE: [&str; 5] = ["ア", "イ", "ウ", "エ", "オ"];

/// The letter under its mark: á is a, ñ is n.
pub(crate) fn bare(c: char) -> Option<char> {
    let from = "áàâäãåāăéèêëēĕěíìîïīĭóòôöõōŏőúùûüūŭůűñńňçćčýÿžźżšśşřŕďťľĺğģ";
    let to = "aaaaaaaaeeeeeeeiiiiiioooooooouuuuuuuunnncccyyzzzsssrrdtllgg";
    let low = c.to_lowercase().next()?;
    match from.chars().position(|f| f == low) {
        Some(i) => to.chars().nth(i),
        None if ('\u{300}'..='\u{36f}').contains(&c) => None,
        None => Some(low),
    }
}
pub fn katakana(name: &str) -> String {
    if name.chars().any(|c| c.is_alphabetic() && c as u32 > 0x24f) {
        return name.to_owned();
    }
    let plain: String = name.chars().filter_map(bare).collect();
    plain.split(|c: char| c.is_whitespace() || "-_/&+.,".contains(c)).filter(|w| !w.is_empty()).map(word).collect::<Vec<_>>().join("・")
}
fn word(raw: &str) -> String {
    let mut w: Vec<char> = raw.chars().filter(char::is_ascii_alphanumeric).collect();
    if !w.iter().any(char::is_ascii_alphabetic) {
        return raw.to_owned();
    }
    let vowel = |c: Option<&char>| c.and_then(|c| VOWELS.find(*c));
    // a final e after a consonant is not sounded (make, smile), save in short words
    if w.len() > 3 && w.last() == Some(&'e') && vowel(w.get(w.len() - 2)).is_none() {
        w.pop();
    }
    let v = |k: usize| vowel(w.get(k));
    let mut s = String::new();
    let mut i = 0;
    while i < w.len() {
        let c = w[i];
        let two: String = w[i..(i + 2).min(w.len())].iter().collect();
        if c.is_ascii_digit() {
            s.push(c);
            i += 1;
            continue;
        }
        let long = match two.as_str() {
            "ee" | "ea" | "ie" => "イー",
            "oo" => "ウー",
            "oa" | "au" | "aw" => "オー",
            "ai" | "ay" | "ei" | "ey" => "エイ",
            "ou" => "アウ",
            "ow" => if i + 2 >= w.len() { "オウ" } else { "アウ" },
            "er" | "ir" | "ur" | "ar" if v(i + 2).is_none() => "アー",
            "or" if v(i + 2).is_none() => "オー",
            _ => "",
        };
        if !long.is_empty() {
            s += long;
            i += 2;
            continue;
        }
        if let Some(n) = v(i) {
            s += ALONE[n];
            i += 1;
            continue;
        }
        if c == 'y' && v(i + 1).is_none() {
            s += "イ";
            i += 1;
            continue;
        }
        // the consonant: two letters or one; c sounds s before e, i and y
        let one = c.to_string();
        let (key, next) = if two == "ck" {
            ("k", i + 2)
        } else if two.len() == 2 && ROWS.iter().any(|r| r.0 == two) {
            (two.as_str(), i + 2)
        } else if c == 'c' {
            (if matches!(w.get(i + 1), Some('e' | 'i' | 'y')) { "s" } else { "k" }, i + 1)
        } else {
            (one.as_str(), i + 1)
        };
        let row = ROWS.iter().find(|r| r.0 == key).map_or(&ROWS[0].1, |r| &r.1);
        // a doubled consonant before a vowel is held
        if w.get(next) == Some(&c) && !"nlrmh".contains(c) && v(next + 1).is_some() {
            s += "ッ";
            i = next;
            continue;
        }
        if let Some(n) = v(next) {
            let pair: String = w[next..(next + 2).min(w.len())].iter().collect();
            let (end, rest) = (next + 2 >= w.len(), v(next + 2).is_some());
            let (at, tail) = match pair.as_str() {
                "ea" => (3, if end { "ア" } else { "ー" }),
                "ee" | "ie" => (1, "ー"),
                "oo" => (2, "ー"),
                "oa" | "au" | "aw" => (4, "ー"),
                "ai" | "ay" | "ei" | "ey" => (3, "イ"),
                "ou" => (0, "ウ"),
                "ow" => (if end { 4 } else { 0 }, "ウ"),
                "er" | "ar" | "ir" | "ur" if !rest => (0, "ー"),
                "or" if !rest => (4, "ー"),
                _ => (n, ""),
            };
            s += row[at];
            s += tail;
            i = next + if tail.is_empty() { 1 } else { 2 };
        } else if w.get(next) == Some(&'y') && v(next + 1).is_none() {
            s += row[1];
            i = next + 1;
        } else {
            // a short vowel before a closing k, t or p is held
            if (two == "ck" || next >= w.len() && matches!(key, "k" | "t" | "p")) && i > 0 && v(i - 1).is_some() {
                s += "ッ"
            }
            s += row[5];
            i = next;
        }
    }
    s
}
#[cfg(test)]
mod tests {
    #[test]
    fn it_sounds_as_the_web_does() {
        // printed by core/kana.ts
        for line in include_str!("kana.txt").lines() {
            let (name, kana) = line.split_once('\t').unwrap();
            assert_eq!(super::katakana(name), kana, "{name}")
        }
    }
}
