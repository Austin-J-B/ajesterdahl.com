// Project a rippling sphere of latitude rings, fading points on the far side.
const canvas = document.querySelector("canvas");
const conversation = document.querySelector(".chat-log");
// Keep the rose vein attached to the same rings as the surface turns.
const rings = Array.from({length:84}, (_, i) => {
  const fade = Math.min(1, Math.max(0, (8 - Math.abs(i - 42)) / 6));
  const tint = fade * fade * (3 - 2 * fade);
  return { tint, color:"rgb(255," + (255 - 161*tint) + "," + (255 - 88*tint) + ")" };
});
let activity = 0, phase = 0;
const ctx = canvas.getContext("2d");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let angle = 0, last = 0, animation;
function draw(now) {
  if (!canvas.clientWidth || document.hidden) return;
  animation = reduced.matches ? null : requestAnimationFrame(draw);
  if (now && now - last < 32) return;
  const elapsed = reduced.matches ? 0 : Math.max(0, Math.min(60, now - last));
  const waiting = conversation.getAttribute("aria-busy") === "true";
  activity += (Number(waiting) - activity) * (1 - Math.exp(-elapsed / 450));
  if (activity > .001) phase += elapsed * 2 * Math.PI / 5400;
  angle += elapsed * (document.body.classList.contains("active") ? .000055 : .00013);
  last = now;
  const r = Math.min(canvas.width, canvas.height) * .403;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const tilt = .48 + .3 * Math.sin(angle);
  const c = Math.cos(tilt), s = Math.sin(tilt);
  for (let i = 1; i < 84; i++) {
    const {tint, color} = rings[i];
    ctx.fillStyle = color;
    const size = Math.max(1.6 + .8*tint, r * (.006 + .002*tint));
    const a = Math.PI * i / 84;
    const n = Math.ceil(200 * Math.sin(a));
    for (let j = 0; j < n; j++) {
      const longitude = 2 * Math.PI * j / n;
      const b = longitude + angle;
      // One soft crest travels along the vein while the request is outstanding.
      const pulse = tint && activity > .001
        ? activity * tint * (.5 + .5 * Math.cos(longitude - phase)) ** 5 : 0;
      const wave = Math.sin(5*a + 3*b - angle*5);
      const radius = Math.sin(a) * (1 + .16 * wave + .024 * pulse);
      const x = radius * Math.cos(b), z = radius * Math.sin(b);
      const y = Math.cos(a) + .15 * wave * Math.sin(a);
      const v = y*c - z*s;
      ctx.globalAlpha = Math.min(1, .12 + .74 * Math.pow(.55 + .45*(z*c+y*s), 2));
      ctx.globalAlpha = Math.min(1, ctx.globalAlpha * (1 + .45*tint + .85*pulse));
      const point = size * (1 + .32 * pulse);
      ctx.fillRect(canvas.width/2 + r*(.86*x + .5*v), canvas.height/2 + r*(.86*v - .5*x), point, point);
    }
  }
}
function resize() {
  cancelAnimationFrame(animation);
  canvas.width = canvas.clientWidth * 2;
  canvas.height = canvas.clientHeight * 2;
  draw(0);
}
new ResizeObserver(resize).observe(canvas);
reduced.onchange = resize;
document.addEventListener("visibilitychange", resize);
