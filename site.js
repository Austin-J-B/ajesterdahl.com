const frames = [...document.querySelectorAll(".frame")];
// Half the collection is axial. Interleave the two shuffled groups so
// even the wrap from the last scan to the first changes perspective.
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
const axial = frame => /-ax[.-]/.test(frame.src);
const groups = shuffle([
  shuffle(frames.filter(axial)),
  shuffle(frames.filter(frame => !axial(frame)))
]);
frames[0].classList.remove("is-on");
const slides = Array.from({ length: Math.max(...groups.map(group => group.length)) },
  (_, i) => groups.map(group => group[i])).flat().filter(Boolean);

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const play = document.querySelector("#play");
let running = !motion.matches;
let index = 0;
let timer;

function schedule() {
  clearTimeout(timer);
  play.textContent = running ? "Ⅱ" : "▷";
  play.setAttribute("aria-label", running ? "Pause slideshow" : "Play slideshow");
  if (running && !document.hidden) timer = setTimeout(() => show(index + 1), 8000);
}

function show(n) {
  slides[index].classList.remove("is-on");
  index = (n + slides.length) % slides.length;
  const frame = slides[index];
  frame.classList.add("is-on");
  const names = { sag: "Sagittal", cor: "Coronal", ax: "Axial", sheet: "Contact sheet" };
  document.querySelector(".scan-label").textContent = frame.getAttribute("src")
    .split("/").pop().split(".")[0].split("-").map(x => names[x] || x.toUpperCase()).join(" · ");
  document.querySelector("#count").textContent = String(index + 1).padStart(2, "0") + " / " + slides.length;
  schedule();
}

document.querySelector("#prev").onclick = () => show(index - 1);
document.querySelector("#next").onclick = () => show(index + 1);
play.onclick = () => { running = !running; schedule(); };
document.addEventListener("visibilitychange", schedule);
motion.onchange = () => { running = !motion.matches; schedule(); };
show(0);
