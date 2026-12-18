// MediaRecorder emits a stream in Chromium with an unknown segment size and no
// duration. Leave indexed or already finalised files alone. Rebuild the tiny
// Segment Info only, keeping all encoded clusters as Blob slices.
function read(bytes: Uint8Array, at: number) {
  const width = bytes[at] ? Math.clz32(bytes[at]) - 23 : 0;
  if (!width || width > 8 || at + width > bytes.length) return;
  let n = bytes[at] & (255 >> width);
  for (let i = 1; i < width; i++) n = n * 256 + bytes[at + i];
  return { width, n, body: at + width };
}
export async function finishWebM(blob: Blob, seconds: number) {
  if (
    !blob.type.startsWith("video/webm") ||
    !(seconds > 0 && Number.isFinite(seconds))
  )
    return blob;
  const bytes = new Uint8Array(await blob.slice(0, 8192).arrayBuffer());
  const signature = (offset: number, ...id: number[]) =>
    id.every((b, i) => b === bytes[offset + i]);
  if (!signature(0, 0x1a, 0x45, 0xdf, 0xa3)) return blob;
  const head = read(bytes, 4);
  if (!head) return blob;
  const segment = head.body + head.n;
  if (!signature(segment, 0x18, 0x53, 0x80, 0x67)) return blob;
  const extent = read(bytes, segment + 4);
  if (!extent || extent.n !== 2 ** (7 * extent.width) - 1) return blob;
  const pos = extent.body;
  if (!signature(pos, 0x15, 0x49, 0xa9, 0x66)) return blob;
  const info = read(bytes, pos + 4);
  if (
    !info ||
    info.n > 115 ||
    !signature(info.body + info.n, 0x16, 0x54, 0xae, 0x6b)
  )
    return blob;
  let scale = 1e6;
  for (let i = info.body; i < info.body + info.n;) {
    if (signature(i, 0x44, 0x89) || signature(i, 0xbf)) return blob;
    const id = read(bytes, i);
    if (!id) return blob;
    const item = read(bytes, id.body);
    if (!item || item.body + item.n > info.body + info.n) return blob;
    if (signature(i, 0x2a, 0xd7, 0xb1)) {
      scale = 0;
      for (let j = 0; j < item.n; j++)
        scale = scale * 256 + bytes[item.body + j];
      if (!scale) return blob;
    }
    i = item.body + item.n;
  }
  const clock = new DataView(new ArrayBuffer(11));
  clock.setUint16(0, 0x4489);
  clock.setUint8(2, 0x88);
  clock.setFloat64(3, (seconds * 1e9) / scale);
  return new Blob(
    [
      blob.slice(0, pos + 4),
      new Uint8Array([128 + info.n + 11]),
      blob.slice(info.body, info.body + info.n),
      clock.buffer,
      blob.slice(info.body + info.n),
    ],
    { type: blob.type },
  );
}
