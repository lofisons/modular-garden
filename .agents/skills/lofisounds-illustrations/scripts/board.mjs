// Coordinates for a canvas or an SVG viewBox. Each tuple is [x,y,width,height].
export function board(width, height) {
  const u = Math.min(width, height) / 1080;
  const w = width / u, h = height / u;
  const wide = w >= 1920 - 1e-6;
  const scale = wide ? 1 : Math.min((w - 88) / 1100, (h - 195) / 1310);
  const left = wide ? 70 : (w - 1100 * scale) / 2;
  const top = wide ? 220 : 146 + (h - 188 - 1310 * scale) / 2;
  const box = (x,y,a,b) => [(left+x*scale)*u,(top+y*scale)*u,a*scale*u,b*scale*u];
  return {
    deck: box(0,0,536,480),
    player: box(wide ? 0 : 564, wide ? 530 : 115,536,250),
    device: box(wide ? w-1240 : 0,wide ? 0 : 530,1100,780),
  };
}

export function reels(seconds, duration, speed = 145) {
  const t = Math.min(Math.max(seconds,0),duration);
  const share = t / Math.max(duration, 0.001);
  const full = 164, core = 67, area = full ** 2 - core ** 2;
  const feed = Math.sqrt(full ** 2 - share * area);
  const take = Math.sqrt(core ** 2 + share * area);
  // Integral of speed/radius, in radians relative to the first frame.
  return { feed, take, left: -2*speed*t/(full+feed), right: -2*speed*t/(core+take) };
}

export function slice(seconds, bpm) {
  const beats = Math.max(0, seconds) * (bpm > 0 ? bpm : 120) / 60;
  return { bank: Math.floor(beats / 8), pad: Math.floor(beats * 2) % 16, cursor: (beats % 8) / 8 };
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  const { default: assert } = await import('node:assert/strict');
  for (const [w,h] of [[1920,1080],[1280,720],[1080,1080],[1080,1350],[1080,1920]]) {
    const boxes = Object.values(board(w,h));
    boxes.forEach(([x,y,a,b],i) => {
      assert(x>=0 && y>=0 && x+a<=w && y+b<=h);
      for (const [l,t,c,d] of boxes.slice(i+1)) assert(x+a<=l || l+c<=x || y+b<=t || t+d<=y);
    });
  }
  for (const t of [0,15,30,59]) {
    const a=reels(t,60), b=reels(t+.001,60);
    assert(Math.abs(a.feed**2+a.take**2-164**2-67**2)<1e-8);
    assert(Math.abs((b.left-a.left)*a.feed-(b.right-a.right)*a.take)<.0001);
  }
  assert.deepEqual(slice(4,120),{bank:1,pad:0,cursor:0});
  console.log('Five layouts, tape transport and slice boundary passed');
}
