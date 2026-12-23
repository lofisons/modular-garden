/// Sixteen bits, stereo. It lowers a mix that would clip, and `loud` raises a
/// quiet one to −1 dB.
pub fn wave(frames: &[[f32; 2]], rate: u32, loud: bool) -> Vec<u8> {
    let peak = frames.iter().flatten().fold(0f32, |m, x| m.max(x.abs()));
    let gain = if loud && peak > 1e-6 { 10f32.powf(-0.05) / peak } else { 1. / peak.max(1.) };
    let size = frames.len() as u32 * 4;
    let mut out = Vec::with_capacity(size as usize + 44);
    out.extend(b"RIFF");
    out.extend((36 + size).to_le_bytes());
    out.extend(b"WAVEfmt ");
    out.extend(16u32.to_le_bytes());
    out.extend([1, 0, 2, 0]);
    out.extend(rate.to_le_bytes());
    out.extend((rate * 4).to_le_bytes());
    out.extend([4, 0, 16, 0]);
    out.extend(b"data");
    out.extend(size.to_le_bytes());
    for x in frames.iter().flatten() {
        out.extend(((x * gain * 32767.).round().clamp(-32768., 32767.) as i16).to_le_bytes())
    }
    out
}
