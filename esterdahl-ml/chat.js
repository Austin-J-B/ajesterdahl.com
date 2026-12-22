(function () {
  var form = document.querySelector(".composer");
  var input = document.querySelector("#chat-input");
  var log = document.querySelector(".chat-log");


  var conversation = null;
  const privateView = location.origin === "http://127.0.0.1:8766";
  async function endpoint() {
    if (privateView) return "/chat";
    if (location.origin !== "https://ajesterdahl.com") throw new Error("Unavailable");
    return "https://api.ajesterdahl.com/chat";
  }
  var UNAVAILABLE = "Try again later or email ";

  async function readStream(response, update) {
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
      const {done, value} = await reader.read();
      if (done) throw new Error("Incomplete response");
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.type !== "final") update(event);
        if (event.type === "final") return event;
      }
    }
  }

  function ask(text, update, turn) {
    var controller = new AbortController();
    turn.abort = () => controller.abort();
    var timer = setTimeout(() => controller.abort(), 90000);
    return endpoint().then(url => fetch(url, {
      redirect: "error",
      signal: controller.signal,
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/x-ndjson" },
      body: JSON.stringify({ text: text, conversation: conversation, turn: turn.id })
    })).then(function (res) {
      const response = res.headers.get("Content-Type")?.includes("application/x-ndjson")
        ? readStream(res, event => {
            clearTimeout(timer);
            timer = setTimeout(() => controller.abort(), 90000);
            update(event);
          })
        : res.json().then(data => ({code:res.status, data}));
      return response.then(function ({code, data}) {
        if (data.stopped) return {stopped:true};
        if (code === 409 && data.error === "expired") {
          conversation = null;
          return { answer: "This conversation expired. Send your message again to start a new one.", notice: true };
        }
        if (code !== 200) throw new Error("Unavailable");
        if (data.error === "no_result") {
          return { answer: "The prototype could not complete this turn. Try rephrasing your question.", notice: true, trace: data.trace, debug: data.debug };
        }
        if (data.conversation) conversation = data.conversation;
        return {
          answer: data.answer || UNAVAILABLE,
          trace: data.trace, debug: data.debug
        };
      });
    }).catch(function () {
      return { answer: UNAVAILABLE, reasoning: "" };
    }).finally(() => clearTimeout(timer));
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function formula(source, block, fallback = source) {
    if (!window.katex || source.length > 1024) return fallback;
    const span = element("span", "");
    span.className = block ? "formula block" : "formula";
    try {
      window.katex.render(source, span, {
        displayMode: block, trust: false, strict: "error", throwOnError: true,
        maxSize: 12, maxExpand: 200, output: "htmlAndMathml"
      });
      return span;
    } catch {
      return fallback;
    }
  }

  // Only infer math from a complete numeric expression or a standalone TeX answer.
  function expression(text, block) {
    const value = text.trim();
    if (/^[-+0-9. ()*/^×÷−=]+$/.test(value) && /\d/.test(value)) {
      let tex = value.replace(/−/g, "-").replace(/[×*]/g, "\\times ")
        .replace(/÷/g, "\\div ").replace(/\^\s*(-?\d+(?:\.\d+)?)/g, "^{$1}");
      const ratio = tex.match(/^(-?)(\d+)\s*\/\s*(\d+)$/);
      const quotient = tex.match(/^\(\(([^()/]+)\)\s*\/\s*(\d+)\)$/);
      if (ratio) tex = ratio[1] + "\\frac{" + ratio[2] + "}{" + ratio[3] + "}";
      if (quotient) tex = "\\frac{" + quotient[1] + "}{" + quotient[2] + "}";
      return formula(tex, block, text);
    }
    if (/\\[a-zA-Z]+/.test(value) || (/^[\dA-Za-z+*/^_{}=(). -]+$/.test(value)
        && !/[a-zA-Z]{2}/.test(value) && /[a-zA-Z]/.test(value))) {
      return formula(value, block, text);
    }
    return text;
  }

  function renderMath(body, text, block) {
    const math = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\((.+?)\\\)|\$([^$\n]+?)\$/g;
    let start = 0;
    for (const match of text.matchAll(math)) {
      // Leave ordinary prices such as "$15 and $30" alone.
      if (match[4] && (/\s$/.test(match[4]) || /\d/.test(text[match.index + match[0].length] || ""))) continue;
      body.append(text.slice(start, match.index),
        formula(match[1] || match[2] || match[3] || match[4], !!(match[1] || match[2]), match[0]));
      start = match.index + match[0].length;
    }
    if (start) body.append(text.slice(start));
    else text.split(/(\n\n)/).forEach(line => body.append(expression(line, block)));
  }

  function stepLine(text) {
    const line = element("li", "");
    const pos = text.lastIndexOf(" · ");
    if (pos < 0) renderMath(line, text, false);
    else {
      if (text.startsWith("Selected answer")) line.className = "selected-math";
      line.append(text.slice(0, pos + 3));
      renderMath(line, text.slice(pos + 3), false);
    }
    return line;
  }

  function inspectTurn(trace, debug) {
    const details = document.createElement("details");
    details.className = "cot";
    const count = trace.steps.length;
    details.append(element("summary", "Reasoning · " + count + (count === 1 ? " step" : " steps")));
    details.append(element("code", trace.status), element("p", trace.summary));
    const list = document.createElement("ol");
    for (const line of trace.steps) list.append(stepLine(line));
    details.append(count ? list : element("p", "No step was decoded."));
    if (privateView && debug) {
      const raw = document.createElement("details");
      raw.append(element("summary", "Debug · Raw .pellk"));
      raw.addEventListener("toggle", () => {
        if (!raw.open || raw.querySelector("pre")) return;
        const json = JSON.stringify(debug, null, 2);
        const download = element("button", "Save JSON");
        download.type = "button";
        download.onclick = () => {
          const link = document.createElement("a");
          link.href = URL.createObjectURL(new Blob([json], {type:"application/json"}));
          link.download = "pellucid-turn-" + Date.now() + ".json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        };
        const pre = element("pre", json);
        pre.tabIndex = 0;
        raw.append(download, pre);
      });
      details.append(raw);
    }
    return details;
  }

  function addMessage(role, text, result = {}) {
    var item = document.createElement("article");
    item.className = "bubble bubble-" + role;

    if (role === "assistant") {
      var speaker = document.createElement("div");
      speaker.className = "speaker";
      speaker.textContent = text === UNAVAILABLE ? "Connection unavailable" : result.notice ? "Demo status" : "Pellucid";
      item.appendChild(speaker);
    }

    if (result.trace) item.appendChild(inspectTurn(result.trace, result.debug));

    var body = document.createElement("p");
    if (role === "assistant" && !result.notice && !result.stopped) renderMath(body, text, true);
    else body.textContent = text;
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

  const button = form.querySelector("button");
  let current;
  // pagehide covers reload, navigation and tab close without stopping on tab switches.
  window.addEventListener("pagehide", () => {
    const turn = current;
    if (!turn || turn.finished) return;
    clearInterval(turn.heartbeat);
    turn.stopping = true;
    try {
      navigator.sendBeacon(privateView ? "/chat" : "https://api.ajesterdahl.com/chat",
        JSON.stringify({cancel:turn.key || turn.id}));
    } finally {
      turn.abort();
    }
  });
  async function cancel(turn) {
    if (!turn.key || turn.sent) return;
    turn.sent = true;
    try {
      const response = await fetch(await endpoint(), {
        method:"POST", redirect:"error", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({cancel:turn.key}), signal:AbortSignal.timeout(5000)
      });
      if (!response.ok && response.status !== 404) turn.abort();
    } catch { turn.abort(); }
  }
  function stop() {
    if (!current || current.stopping) return;
    current.stopping = true;
    button.disabled = true;
    button.setAttribute("aria-label", "Stopping response");
    current.label.textContent = "Stopping…";
    current.limit = setTimeout(current.abort, 8000);
    cancel(current);
  }
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && current) stop();
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (current) return stop();
    var text = input.value.trim();
    if (!text || input.disabled) return;
    const landed = submitMessage(text);
    input.disabled = true;
    button.setAttribute("aria-label", "Stop response");
    button.title = "Stop response (Esc)";
    const square = element("span", "");
    square.style.cssText = "display:block;width:11px;height:11px;border-radius:2px;background:currentColor;margin:auto";
    button.replaceChildren(square);
    const pending = document.createElement("details");
    pending.className = "cot live";
    const label = element("summary", "Connecting to Pellucid…");
    const list = document.createElement("ol");
    const raw = document.createElement("details");
    const pre = document.createElement("pre");
    raw.append(element("summary", "Debug · Live .pellk steps"), pre);
    pending.append(label, list);
    if (privateView) pending.append(raw);
    const events = [];
    const partial = element("p", "");
    partial.hidden = true;
    const turn = current = {label, id: crypto.randomUUID()};
    // A short lease also covers lost beacons, crashes and dropped connections.
    turn.heartbeat = setInterval(() => {
      if (turn.stopping) return;
      endpoint().then(url => fetch(url, {method:"POST", redirect:"error",
        body:JSON.stringify({heartbeat:turn.id}), signal:AbortSignal.timeout(5000)
      })).catch(() => {});
    }, 6000);
    const live = element("article", "");
    live.className = "bubble bubble-assistant";
    live.append(pending, partial);
    function update(event) {
      if (event.type === "start") {
        if (!turn.stopping) label.textContent = "Reading your message…";
        turn.key = event.cancel;
        if (turn.stopping) cancel(turn);
        return;
      }
      if (turn.stopping) return;
      if (event.type === "stage") {
        if (!events.length) label.textContent = event.stage === "reading"
          ? "Reading your message…" : "Reasoning · Preparing the first step…";
        return;
      }
      if (event.type === "answer") {
        partial.hidden = false;
        partial.append(event.text);
        log.scrollTop = log.scrollHeight;
        return;
      }
      events.push(event);
      const follow = list.scrollHeight - list.clientHeight - list.scrollTop < 10;
      const followRaw = pre.scrollHeight - pre.clientHeight - pre.scrollTop < 10;
      label.textContent = "Reasoning · " + events.length + (events.length === 1 ? " step" : " steps") + " · Live";
      list.append(stepLine(event.text));
      if (privateView) pre.append(JSON.stringify(event.raw, null, 2) + "\n");
      if (follow) list.scrollTop = list.scrollHeight;
      if (followRaw) pre.scrollTop = pre.scrollHeight;
    }
    landed.then(function () {
      log.appendChild(live);
      log.scrollTop = log.scrollHeight;
    });
    log.setAttribute("aria-busy", "true");
    const reply = ask(text, update, turn).finally(() => {
      clearInterval(turn.heartbeat);
      turn.finished = true;
      clearTimeout(turn.limit);
      log.removeAttribute("aria-busy");
      button.disabled = true;
    });
    Promise.all([reply, landed]).then(function ([result]) {
      const expanded = pending.open;
      const position = list.scrollTop;
      const top = log.scrollTop;
      current = null;
      if (result.stopped || (turn.stopping && result.answer === UNAVAILABLE)) {
        const note = result.stopped ? "Stopped" : "Stop unconfirmed";
        result.answer = partial.textContent ? partial.textContent + "… · " + note : note;
        result.trace = {status:note, summary:result.stopped ? "This turn was discarded." : "Connection lost.",
          steps:events.map(event => event.text)};
        result.debug = {partial:true, steps:events.map(event => event.raw)};
      }
      if (!result.trace && events.length) {
        result.trace = {status:"interrupted", summary:"Connection lost. Only received steps are shown.",
          steps:events.map(event => event.text)};
        result.debug = {partial:true, steps:events.map(event => event.raw)};
      }
      live.remove();
      input.disabled = false;
      button.disabled = false;
      button.textContent = "↑";
      button.title = "Send message";
      button.setAttribute("aria-label", "Send message");
      const item = addMessage("assistant", result.answer, result);
      const details = item.querySelector(".cot");
      if (expanded && details) {
        details.open = true;
        const finalList = details.querySelector("ol");
        if (finalList) finalList.scrollTop = position;
        const debug = details.querySelector("details");
        if (debug) debug.open = raw.open;
        log.scrollTop = top;
      }
      input.focus({preventScroll:true});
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
