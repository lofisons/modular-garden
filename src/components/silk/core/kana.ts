// An artist's name in katakana, as lofisons writes it under a disc's hub (lofisounds' Disc). An
// ornament, not a translation: a name in any script but Latin stays as it is; a Latin one is
// sounded out the way a loanword is, word by word, joined with ・. The same rules as Android's
// `data/Kana.kt`.

const VOWELS = "aiueo"

/** A consonant's row: its kana before a, i, u, e, o, and alone. */
const ROWS: Record<string, string[]> = {
  k: ["カ", "キ", "ク", "ケ", "コ", "ク"],
  g: ["ガ", "ギ", "グ", "ゲ", "ゴ", "グ"],
  s: ["サ", "シ", "ス", "セ", "ソ", "ス"],
  z: ["ザ", "ジ", "ズ", "ゼ", "ゾ", "ズ"],
  t: ["タ", "ティ", "トゥ", "テ", "ト", "ト"],
  d: ["ダ", "ディ", "ドゥ", "デ", "ド", "ド"],
  n: ["ナ", "ニ", "ヌ", "ネ", "ノ", "ン"],
  h: ["ハ", "ヒ", "フ", "ヘ", "ホ", ""],
  b: ["バ", "ビ", "ブ", "ベ", "ボ", "ブ"],
  p: ["パ", "ピ", "プ", "ペ", "ポ", "プ"],
  m: ["マ", "ミ", "ム", "メ", "モ", "ム"],
  y: ["ヤ", "イ", "ユ", "イェ", "ヨ", "イ"],
  r: ["ラ", "リ", "ル", "レ", "ロ", "ル"],
  l: ["ラ", "リ", "ル", "レ", "ロ", "ル"],
  w: ["ワ", "ウィ", "ウ", "ウェ", "ウォ", "ウ"],
  f: ["ファ", "フィ", "フ", "フェ", "フォ", "フ"],
  v: ["ヴァ", "ヴィ", "ヴ", "ヴェ", "ヴォ", "ヴ"],
  j: ["ジャ", "ジ", "ジュ", "ジェ", "ジョ", "ジ"],
  sh: ["シャ", "シ", "シュ", "シェ", "ショ", "シュ"],
  ch: ["チャ", "チ", "チュ", "チェ", "チョ", "チ"],
  th: ["サ", "シ", "ス", "セ", "ソ", "ス"],
  ph: ["ファ", "フィ", "フ", "フェ", "フォ", "フ"],
  x: ["クサ", "クシ", "クス", "クセ", "クソ", "クス"],
  q: ["クア", "キ", "ク", "ケ", "コ", "ク"],
}
const ALONE: Record<string, string> = { a: "ア", i: "イ", u: "ウ", e: "エ", o: "オ" }

/** A name in katakana: Latin words sounded out, anything else kept. */
export function katakana(name: string): string {
  const plain = name.normalize("NFD").replace(/\p{M}+/gu, "")
  if ([...plain].some((c) => /\p{L}/u.test(c) && c.codePointAt(0)! > 0x24f)) return name
  return plain
    .split(/[\s\-_/&+.,]+/)
    .filter(Boolean)
    .map((w) => word(w.toLowerCase()))
    .join("・")
}

function word(raw: string): string {
  let w = [...raw].filter((c) => (c >= "a" && c <= "z") || (c >= "0" && c <= "9")).join("")
  if (!/[a-z]/.test(w)) return raw
  // a final e after a consonant is not sounded (make, smile), save in short words (the, me)
  if (w.length > 3 && w.endsWith("e") && !VOWELS.includes(w[w.length - 2])) w = w.slice(0, -1)
  const at = (k: number) => (k >= 0 && k < w.length ? w[k] : undefined)
  const isVowel = (k: number) => {
    const c = at(k)
    return c !== undefined && VOWELS.includes(c)
  }
  let s = ""
  let i = 0
  while (i < w.length) {
    const c = w[i]
    if (c >= "0" && c <= "9") {
      s += c
      i++
      continue
    }
    const two = w.slice(i, i + 2)
    // long vowels and diphthongs
    let long: string | null = null
    if (two === "ee" || two === "ea" || two === "ie") long = "イー"
    else if (two === "oo") long = "ウー"
    else if (two === "oa") long = "オー"
    else if (["ai", "ay", "ei", "ey"].includes(two)) long = "エイ"
    else if (two === "ou") long = "アウ"
    else if (two === "ow") long = i + 2 >= w.length ? "オウ" : "アウ"
    else if (two === "au" || two === "aw") long = "オー"
    else if (["er", "ir", "ur", "ar"].includes(two) && !isVowel(i + 2)) long = "アー"
    else if (two === "or" && !isVowel(i + 2)) long = "オー"
    if (long !== null) {
      s += long
      i += 2
      continue
    }
    if (VOWELS.includes(c)) {
      s += ALONE[c]
      i++
      continue
    }
    // y not before a vowel is one
    if (c === "y" && !isVowel(i + 1)) {
      s += "イ"
      i++
      continue
    }
    // the consonant: two letters (sh, ch, th, ph, ck) or one; c sounds s before e, i and y
    let key: string
    let next: number
    if (two === "ck") [key, next] = ["k", i + 2]
    else if (two in ROWS) [key, next] = [two, i + 2]
    else if (c === "c") [key, next] = [at(i + 1) === "e" || at(i + 1) === "i" || at(i + 1) === "y" ? "s" : "k", i + 1]
    else [key, next] = [c, i + 1]
    const row = ROWS[key] ?? ROWS.k
    // a doubled consonant before a vowel is held: ッ
    if (at(next) === c && !"nlrmh".includes(c) && isVowel(next + 1)) {
      s += "ッ"
      i = next
      continue
    }
    const v = at(next)
    if (v !== undefined && VOWELS.includes(v)) {
      // the vowel may be long, or a diphthong: me-a-dow is メー, ta-ke is テイ
      const pair = v + (at(next + 1) ?? " ")
      const rest = isVowel(next + 2)
      let kana = row[VOWELS.indexOf(v)]
      let took = 1
      if (pair === "ea") [kana, took] = [next + 2 >= w.length ? row[3] + "ア" : row[3] + "ー", 2]
      else if (pair === "ee" || pair === "ie") [kana, took] = [row[1] + "ー", 2]
      else if (pair === "oo") [kana, took] = [row[2] + "ー", 2]
      else if (pair === "oa") [kana, took] = [row[4] + "ー", 2]
      else if (["ai", "ay", "ei", "ey"].includes(pair)) [kana, took] = [row[3] + "イ", 2]
      else if (pair === "ou") [kana, took] = [row[0] + "ウ", 2]
      else if (pair === "ow") [kana, took] = [next + 2 >= w.length ? row[4] + "ウ" : row[0] + "ウ", 2]
      else if (pair === "au" || pair === "aw") [kana, took] = [row[4] + "ー", 2]
      else if (["er", "ar", "ir", "ur"].includes(pair) && !rest) [kana, took] = [row[0] + "ー", 2]
      else if (pair === "or" && !rest) [kana, took] = [row[4] + "ー", 2]
      s += kana
      i = next + took
    } else if (v === "y" && !isVowel(next + 1)) {
      s += row[1]
      i = next + 1
    } else {
      // a short vowel before a closing k, t or p is held: ック, ット, ップ
      if ((two === "ck" || (next >= w.length && ["k", "t", "p"].includes(key))) && i > 0 && VOWELS.includes(w[i - 1])) s += "ッ"
      s += row[5]
      i = next
    }
  }
  return s
}
