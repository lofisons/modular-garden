/** A wheel's turns as notches: a mouse gives one a click, a trackpad one every so many px. */
export class Notches {
  private left = 0;
  private at = -1e9;
  take(delta: number, mode: number, time: number): number {
    if (time - this.at > 250 || Math.sign(delta) !== Math.sign(this.left)) this.left = 0;
    this.at = time;
    if (!delta) return 0;
    if (mode > 0 || Math.abs(delta) >= 80) { this.left = 0; return Math.sign(delta); }
    this.left += delta;
    const n = Math.trunc(this.left / 24);
    this.left -= n * 24;
    return n || 0;
  }
}
