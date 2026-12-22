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
// Upload the latitude grid once. Each frame needs only one draw call.
const gl = canvas.getContext("webgl", {antialias:false, premultipliedAlpha:true});
const ctx = gl ? null : canvas.getContext("2d");
function prepareGrid() {
  const points = [];
  for (let i = 1; i < rings.length; i++) {
    const a = Math.PI * i / rings.length;
    const n = Math.ceil(200 * Math.sin(a));
    for (let j = 0; j < n; j++) points.push(a, 2*Math.PI*j/n, rings[i].tint);
  }
  const program = gl.createProgram();
  function shader(type, source) {
    const part = gl.createShader(type);
    gl.shaderSource(part, source);
    gl.compileShader(part);
    if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
    gl.attachShader(program, part);
    gl.deleteShader(part);
  }
  shader(gl.VERTEX_SHADER, `attribute vec3 grid;
    uniform vec2 viewport;
    uniform vec4 motion;
    varying mediump vec4 ink;
    varying mediump float diameter;
    void main() {
      float a=grid.x, b=grid.y+motion.x, tint=grid.z;
      float crest=0.5+0.5*cos(grid.y-motion.y);
      float pulse=motion.z*tint*crest*crest*crest*crest*crest;
      float wave=sin(5.0*a+3.0*b-motion.x*5.0);
      float radius=sin(a)*(1.0+0.16*wave+0.024*pulse);
      float x=radius*cos(b), z=radius*sin(b), y=cos(a)+0.15*wave*sin(a);
      float tilt=0.48+0.3*sin(motion.x);
      float v=y*cos(tilt)-z*sin(tilt);
      float depth=0.55+0.45*(z*cos(tilt)+y*sin(tilt));
      float alpha=min(1.0,(0.12+0.74*depth*depth)*(1.0+0.45*tint+0.85*pulse));
      ink=vec4(1.0,1.0-161.0*tint/255.0,1.0-88.0*tint/255.0,alpha);
      diameter=max(1.6+0.8*tint,motion.w*(0.006+0.002*tint))*(1.0+0.32*pulse);
      gl_PointSize=diameter+2.0;
      gl_Position=vec4(2.0*motion.w*vec2(0.86*x+0.5*v,0.5*x-0.86*v)/viewport,0.0,1.0);
    }`);
  shader(gl.FRAGMENT_SHADER, `precision mediump float;
    varying vec4 ink;
    varying float diameter;
    void main() {
      vec2 d=abs(gl_PointCoord-0.5)*(diameter+2.0);
      vec2 coverage=clamp(0.5*diameter+0.5-d,0.0,1.0);
      float opacity=ink.a*coverage.x*coverage.y;
      gl_FragColor=vec4(ink.rgb*opacity,opacity);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  const grid = gl.getAttribLocation(program, "grid");
  gl.enableVertexAttribArray(grid);
  gl.vertexAttribPointer(grid, 3, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const viewport = gl.getUniformLocation(program, "viewport");
  const motion = gl.getUniformLocation(program, "motion");
  return r => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(viewport, canvas.width, canvas.height);
    gl.uniform4f(motion, angle, phase, activity, r);
    gl.drawArrays(gl.POINTS, 0, points.length/3);
  };
}
let paint = gl && prepareGrid();
canvas.addEventListener("webglcontextlost", event => {
  event.preventDefault();
  cancelAnimationFrame(animation);
});
canvas.addEventListener("webglcontextrestored", () => {
  paint = prepareGrid();
  resize();
});
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let angle = 0, last = 0, animation;
function draw(now) {
  if (!canvas.width || document.hidden || (gl && gl.isContextLost())) return;
  animation = reduced.matches ? null : requestAnimationFrame(draw);
  const elapsed = reduced.matches || !last || !now ? 0 : Math.max(0, Math.min(60, now - last));
  const waiting = conversation.getAttribute("aria-busy") === "true";
  activity += (Number(waiting) - activity) * (1 - Math.exp(-elapsed / 450));
  if (activity > .001) phase += elapsed * 2 * Math.PI / 5400;
  angle += elapsed * (document.body.classList.contains("active") ? .000033 : .000078);
  last = now;
  const r = Math.min(canvas.width, canvas.height) * .403;
  if (paint) return paint(r);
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
  if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  draw(0);
}
new ResizeObserver(resize).observe(canvas);
reduced.onchange = resize;
document.addEventListener("visibilitychange", resize);
