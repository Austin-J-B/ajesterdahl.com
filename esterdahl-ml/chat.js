(function () {
  var form = document.querySelector(".composer");
  var input = document.querySelector("#chat-input");
  var log = document.querySelector(".chat-log");


  var CHAT_URL = "http://127.0.0.1:8766/chat";
  var UNAVAILABLE = "Try again later or email ";

  function ask(text) {
    return fetch(CHAT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text })
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok && !data.answer) throw new Error("bad");
        return {
          answer: data.answer || UNAVAILABLE,
          reasoning: data.reasoning || ""
        };
      });
    }).catch(function () {
      return { answer: UNAVAILABLE, reasoning: "" };
    });
  }

  function addMessage(role, text, reasoning) {
    var item = document.createElement("article");
    item.className = "bubble bubble-" + role;

    if (role === "assistant") {
      var speaker = document.createElement("div");
      speaker.className = "speaker";
      speaker.textContent = text === UNAVAILABLE ? "Connection unavailable" : "Pellucid";
      item.appendChild(speaker);
    }

    if (role === "assistant" && reasoning) {
      var details = document.createElement("details");
      details.className = "cot";
      var summary = document.createElement("summary");
      summary.textContent = "Reasoning";
      var thought = document.createElement("p");
      thought.textContent = reasoning;
      details.appendChild(summary);
      details.appendChild(thought);
      item.appendChild(details);
    }

    var body = document.createElement("p");
    body.textContent = text;
    if (role === "assistant" && text === UNAVAILABLE) {
      var email = document.createElement("a");
      email.href = "mailto:ajesterdahl@pm.me";
      email.textContent = "ajesterdahl@pm.me";
      body.append(email, " to request access.");
    }
    item.appendChild(body);
    log.appendChild(item);
    log.scrollTop = log.scrollHeight;
    return item;
  }

  function submitMessage(text) {
    const first = !document.body.classList.contains("active");
    const animate = first && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const title = document.querySelector("h1");
    const start = input.getBoundingClientRect();
    const box = form.getBoundingClientRect();
    const heading = title.getBoundingClientRect();
    const timing = { duration: 1150, easing: "cubic-bezier(.42,0,.24,1)" };

    if (animate) {
      // Let the landing copy dissolve in place while the title moves away.
      document.querySelectorAll(".intro p").forEach(function (line) {
        const rect = line.getBoundingClientRect();
        Object.assign(line.style, {
          position: "fixed", display: getComputedStyle(line).display,
          left: rect.left + "px", top: rect.top + "px", width: rect.width + "px",
          margin: "0", pointerEvents: "none"
        });
        line.animate([{opacity:1}, {opacity:0}], 320).onfinish = () => line.remove();
      });
      document.body.classList.add("opening");
    }
    document.body.classList.add("active");
    input.value = "";
    input.style.height = "auto";
    const item = addMessage("user", text);
    if (!animate) return Promise.resolve();

    // Measure the final layout once. Animate back from the original screen positions.
    const end = item.querySelector("p").getBoundingClientRect();
    const target = form.getBoundingClientRect();
    const label = title.getBoundingClientRect();
    function shift(x, y) { return "translate(" + x + "px," + y + "px)"; }
    const dx = start.left - end.left;
    const dy = start.top + 5 - end.top;
    const moves = [
      title.animate([
        {transform:shift(heading.left-label.left, heading.top-label.top) + " scale(" + heading.width/label.width + ")"},
        {transform:"none"}
      ], timing),
      form.animate([
        {transform:shift(box.left-target.left, box.top-target.top), width:box.width+"px", height:box.height+"px"},
        {transform:"none", width:target.width+"px", height:target.height+"px"}
      ], timing),
      item.animate([
        {transform:shift(dx,dy), backgroundColor:"transparent", borderColor:"transparent"},
        {transform:shift(dx*.45,dy*.64), backgroundColor:"#171919", borderColor:"#333"},
        {transform:"none", backgroundColor:"#171919", borderColor:"#333"}
      ], timing)
    ];
    return Promise.allSettled(moves.map(move => move.finished)).then(function () {
      document.body.classList.remove("opening");
      log.scrollTop = log.scrollHeight;
    });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text || input.disabled) return;
    const landed = submitMessage(text);
    input.disabled = true;
    form.querySelector("button").disabled = true;
    const pending = document.createElement("p");
    pending.className = "chat-hint";
    pending.textContent = "\u2026";
    landed.then(function () {
      log.appendChild(pending);
      log.scrollTop = log.scrollHeight;
    });
    log.setAttribute("aria-busy", "true");
    const reply = ask(text).finally(() => log.removeAttribute("aria-busy"));
    Promise.all([reply, landed]).then(function ([result]) {
      pending.remove();
      input.disabled = false;
      form.querySelector("button").disabled = false;
      addMessage("assistant", result.answer, result.reasoning);
      input.focus();
    });
  });

  input.addEventListener("input", function () {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
  });

  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
})();
