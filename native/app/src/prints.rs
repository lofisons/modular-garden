// SPDX-License-Identifier: GPL-3.0-only
//! Colours of lofisounds, for what an audience sees. Written from
//! src/components/lofisounds/core/schemes.ts and src/Prints.tsx: paper, ink,
//! orange, sky, lilac, green and the register that prints off its place.

#[derive(Clone, Copy, PartialEq)]
pub struct Print {
    pub name: &'static str,
    pub label: &'static str,
    pub dark: bool,
    pub colors: [u32; 7],
}
#[rustfmt::skip]
pub const PRINTS: &[Print] = &[
    Print { name: "lofisons", label: "lofisons", dark: false, colors: [0xf8ebd5, 0x2119c4, 0xfa7c20, 0x51a7f4, 0xdca8e4, 0x15ad6e, 0xf0a48a] },
    Print { name: "lofisons:dark", label: "lofisons · oscuro", dark: true, colors: [0x2119c4, 0xfbf1e2, 0xfa7c20, 0x51a7f4, 0xdca8e4, 0x15ad6e, 0xf0a48a] },
    Print { name: "softpaper", label: "Papel suave", dark: false, colors: [0xf8ebd5, 0x2e2e2e, 0xc1774c, 0x5385b4, 0x9e75a5, 0x4b8a67, 0xdac8aa] },
    Print { name: "softcarbon", label: "Carbón suave", dark: true, colors: [0x25221f, 0xd7d0c4, 0xdea279, 0x8bb6df, 0xcda9d2, 0x7fbb98, 0x423c35] },
    Print { name: "monochrome", label: "Monocromo", dark: false, colors: [0xf2f1ed, 0x151515, 0x151515, 0x3a3a3a, 0x5a5a5a, 0x8a8a8a, 0xbdbcb8] },
    Print { name: "monochrome:dark", label: "Monocromo · oscuro", dark: true, colors: [0x161616, 0xededeb, 0xededeb, 0xcfcfcd, 0xa9a9a7, 0x7a7a78, 0x4a4a48] },
    Print { name: "monochrome:amoled", label: "Monocromo · AMOLED", dark: true, colors: [0x000000, 0xffffff, 0xffffff, 0xd6d6d6, 0xb0b0b0, 0x7c7c7c, 0x3c3c3c] },
    Print { name: "catppuccin", label: "Catppuccin", dark: false, colors: [0xeff1f5, 0x4c4f69, 0xfe640b, 0x1e66f5, 0x8839ef, 0x40a02b, 0xdc8a78] },
    Print { name: "catppuccin:dark", label: "Catppuccin · oscuro", dark: true, colors: [0x1e1e2e, 0xcdd6f4, 0xfab387, 0x89b4fa, 0xcba6f7, 0xa6e3a1, 0xf2cdcd] },
    Print { name: "dracula", label: "Dracula", dark: false, colors: [0xfffbeb, 0x1f1f1f, 0xa34d14, 0x036a96, 0x644ac9, 0x14710a, 0xa3144d] },
    Print { name: "dracula:dark", label: "Dracula · oscuro", dark: true, colors: [0x282a36, 0xf8f8f2, 0xffb86c, 0x8be9fd, 0xbd93f9, 0x50fa7b, 0xff79c6] },
    Print { name: "tokyonight", label: "Tokyo Night", dark: false, colors: [0xe1e2e7, 0x343b58, 0xb15c00, 0x2e7de9, 0x9854f1, 0x587539, 0x9854f1] },
    Print { name: "tokyonight:dark", label: "Tokyo Night · oscuro", dark: true, colors: [0x1a1b26, 0xc0caf5, 0xff9e64, 0x7aa2f7, 0xbb9af7, 0x9ece6a, 0xbb9af7] },
    Print { name: "osakajade", label: "Osaka Jade", dark: false, colors: [0xeef0e2, 0x17352b, 0xa68a0f, 0x2f7566, 0xa24a7a, 0x3c7a50, 0x63b39b] },
    Print { name: "osakajade:dark", label: "Osaka Jade · oscuro", dark: true, colors: [0x111c18, 0xc1c497, 0xe5c736, 0x2dd5b7, 0xd2689c, 0x549e6a, 0x2dd5b7] },
    Print { name: "everforest", label: "Everforest", dark: false, colors: [0xfdf6e3, 0x5c6a72, 0xf57d26, 0x3a94c5, 0xdf69ba, 0x8da101, 0xdbbc7f] },
    Print { name: "everforest:dark", label: "Everforest · oscuro", dark: true, colors: [0x2d353b, 0xd3c6aa, 0xe69875, 0x7fbbb3, 0xd699b6, 0xa7c080, 0xdbbc7f] },
    Print { name: "gruvbox", label: "Gruvbox", dark: false, colors: [0xfbf1c7, 0x3c3836, 0xaf3a03, 0x076678, 0x8f3f71, 0x79740e, 0xd79921] },
    Print { name: "gruvbox:dark", label: "Gruvbox · oscuro", dark: true, colors: [0x282828, 0xebdbb2, 0xfe8019, 0x83a598, 0xd3869b, 0xb8bb26, 0xfabd2f] },
    Print { name: "atom", label: "Atom", dark: false, colors: [0xffffff, 0x4d4d4c, 0xf5871f, 0x4271ae, 0x8959a8, 0x718c00, 0xeab700] },
    Print { name: "atom:dark", label: "Atom · oscuro", dark: true, colors: [0x1d1f21, 0xc5c8c6, 0xde935f, 0x81a2be, 0xb294bb, 0xb5bd68, 0xf0c674] },
    Print { name: "onedark", label: "One Dark", dark: false, colors: [0xfafafa, 0x383a42, 0x986801, 0x4078f2, 0xa626a4, 0x50a14f, 0xc18401] },
    Print { name: "onedark:dark", label: "One Dark · oscuro", dark: true, colors: [0x282c34, 0xabb2bf, 0xd19a66, 0x61afef, 0xc678dd, 0x98c379, 0xe5c07b] },
    Print { name: "ayu", label: "Ayu", dark: false, colors: [0xfcfcfc, 0x5c6166, 0xfa8d3e, 0x399ee6, 0xa37acc, 0x86b300, 0xf2ae49] },
    Print { name: "ayu:dark", label: "Ayu · oscuro", dark: true, colors: [0x0b0e14, 0xbfbdb6, 0xff8f40, 0x59c2ff, 0xd2a6ff, 0xaad94c, 0xe6b450] },
    Print { name: "nord", label: "Nord", dark: false, colors: [0xeceff4, 0x2e3440, 0xd08770, 0x5e81ac, 0xb48ead, 0xa3be8c, 0x88c0d0] },
    Print { name: "nord:dark", label: "Nord · oscuro", dark: true, colors: [0x2e3440, 0xeceff4, 0xd08770, 0x88c0d0, 0xb48ead, 0xa3be8c, 0x81a1c1] },
    Print { name: "solarized", label: "Solarized", dark: false, colors: [0xfdf6e3, 0x475b62, 0xcb4b16, 0x268bd2, 0x6c71c4, 0x859900, 0xb58900] },
    Print { name: "solarized:dark", label: "Solarized · oscuro", dark: true, colors: [0x002b36, 0x93a1a1, 0xcb4b16, 0x268bd2, 0x6c71c4, 0x859900, 0xb58900] },
    Print { name: "rosepine", label: "Rosé Pine", dark: false, colors: [0xfaf4ed, 0x575279, 0xea9d34, 0x56949f, 0x907aa9, 0x286983, 0xd7827e] },
    Print { name: "rosepine:dark", label: "Rosé Pine · oscuro", dark: true, colors: [0x191724, 0xe0def4, 0xf6c177, 0x9ccfd8, 0xc4a7e7, 0x31748f, 0xebbcba] },
    Print { name: "kanagawa", label: "Kanagawa", dark: false, colors: [0xf2ecbc, 0x545464, 0xcc6d00, 0x4d699b, 0x624c83, 0x6f894e, 0xb35b79] },
    Print { name: "kanagawa:dark", label: "Kanagawa · oscuro", dark: true, colors: [0x1f1f28, 0xdcd7ba, 0xffa066, 0x7e9cd8, 0x957fb8, 0x98bb6c, 0xd27e99] },
    Print { name: "ume", label: "Ume", dark: false, colors: [0xfbe5e3, 0x6b174c, 0xf4683f, 0x6f9ee7, 0xe792bd, 0x34927a, 0xffa67e] },
    Print { name: "pino", label: "Pino", dark: false, colors: [0xe9f2dc, 0x104b44, 0xf17136, 0x57b6ae, 0xd58bb3, 0x87be52, 0xf6b682] },
    Print { name: "navidad", label: "Navidad", dark: false, colors: [0xfbf0dc, 0x0e4a3c, 0xd9362b, 0x86c1cf, 0xf0705c, 0x4aa565, 0xf5b83d] },
    Print { name: "navidad:dark", label: "Nochebuena", dark: true, colors: [0x0f3530, 0xfbf0dc, 0xe8432f, 0x7fc3d1, 0xf2806c, 0x57b06f, 0xf7c14b] },
];
impl Print {
    /// The two of Christmas come with snow, lights and a poinsettia.
    pub fn feast(&self) -> bool {
        self.name.starts_with("navidad")
    }
}

/// One's own three colours, and the print that comes out of them.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Mix {
    pub paper: u32,
    pub ink: u32,
    pub accent: u32,
}
pub const OWN: &str = "custom";
impl Default for Mix {
    fn default() -> Self {
        Self { paper: 0xf8ebd5, ink: 0x2119c4, accent: 0xfb542e }
    }
}
pub fn parts(c: u32) -> [f64; 3] {
    [16, 8, 0].map(|b| (c >> b & 255) as f64)
}
fn between(a: u32, b: u32, k: f64) -> u32 {
    let (x, y) = (parts(a), parts(b));
    (0..3).fold(0, |c, i| c << 8 | (x[i] + (y[i] - x[i]) * k + 0.5).floor() as u32)
}
fn light(c: u32) -> f64 {
    let [r, g, b] = parts(c).map(|v| v / 255.).map(|c| if c <= 0.03928 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) });
    0.2126 * r + 0.7152 * g + 0.0722 * b
}
impl Mix {
    pub fn print(self) -> Print {
        let Self { paper, ink, accent } = self;
        let [r, g, b] = parts(paper);
        Print {
            name: OWN,
            label: "Tu mezcla",
            dark: 0.2126 * r + 0.7152 * g + 0.0722 * b < 128.,
            colors: [paper, ink, accent, ink, between(accent, ink, 0.5), between(ink, paper, 0.45), between(accent, paper, 0.35)],
        }
    }
    /// Whether words can be read on this paper.
    pub fn reads(self) -> bool {
        let (a, b) = (light(self.paper), light(self.ink));
        (a.max(b) + 0.05) / (a.min(b) + 0.05) >= 4.5
    }
    pub fn text(self) -> String {
        [self.paper, self.ink, self.accent].map(|c| format!("#{c:06x}")).join(" ")
    }
    pub fn read(text: &str) -> Option<Self> {
        let all: Vec<u32> = text.split_whitespace().map(hex).collect::<Option<_>>()?;
        let [paper, ink, accent] = all[..] else { return None };
        Some(Self { paper, ink, accent })
    }
}
pub fn hex(v: &str) -> Option<u32> {
    let v = v.trim().trim_start_matches('#');
    (v.len() == 6 && v.bytes().all(|b| b.is_ascii_hexdigit())).then(|| u32::from_str_radix(v, 16).ok())?
}
pub fn names() -> Vec<String> {
    PRINTS.iter().map(|p| p.name).chain([OWN]).map(Into::into).collect()
}
/// The print that somebody meant: `nord:light` is `nord`, and one that has a
/// single side has it at any time of the day.
pub fn meant(name: &str) -> String {
    let base = name.split(':').next().unwrap_or("");
    [name, base].into_iter().find(|n| known(n)).unwrap_or(PRINTS[0].name).into()
}
pub fn known(name: &str) -> bool {
    name == OWN || PRINTS.iter().any(|p| p.name == name)
}
pub fn find(name: &str, mix: Mix) -> Print {
    if name == OWN { mix.print() } else { *PRINTS.iter().find(|p| p.name == name).unwrap_or(&PRINTS[0]) }
}
