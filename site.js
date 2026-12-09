(function () {
  var frames = Array.prototype.slice.call(document.querySelectorAll(".frame"));
  if (frames.length < 2) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  var order = shuffle(frames.slice());
  var index = 0;

  frames.forEach(function (frame) {
    frame.classList.remove("is-on");
  });
  order[0].classList.add("is-on");

  function advance() {
    order[index].classList.remove("is-on");
    index += 1;
    if (index >= order.length) {
      var previous = order[order.length - 1];
      shuffle(order);
      if (order.length > 1 && order[0] === previous) {
        var swap = 1 + Math.floor(Math.random() * (order.length - 1));
        var tmp = order[0];
        order[0] = order[swap];
        order[swap] = tmp;
      }
      index = 0;
    }
    order[index].classList.add("is-on");
    window.setTimeout(advance, 10000);
  }

  window.setTimeout(advance, 5000);
})();
