// Keep real links and browser history, including in local file previews.
(() => {
  const main = document.querySelector("main");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const current = document.querySelector("nav [aria-current]");
  const reset = () => document.body.classList.remove("leaving");
  window.addEventListener("pageshow", reset);

  document.querySelectorAll("header a, .project-link").forEach(link => {
    link.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey || reduced.matches) return;
      if (link.href === current.href) return;
      event.preventDefault();
      if (document.body.classList.contains("leaving")) return;
      document.body.classList.add("leaving");
      Promise.allSettled(main.getAnimations().map(animation => animation.finished))
        .then(() => location.assign(link.href));
    });
  });
})();
