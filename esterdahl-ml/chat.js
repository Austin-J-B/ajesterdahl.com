(function () {
  var form = document.querySelector(".composer");
  var input = document.querySelector("#chat-input");
  var log = document.querySelector(".chat-log");


  var conversation = null;
  const privateView = location.origin === "http://127.0.0.1:8766";
  async function endpoint(signal) {
    if (privateView) return "/chat";
    if (location.origin !== "https://ajesterdahl.com") throw new Error("Unavailable");
    const config = await fetch("server.json?t=" + Date.now(), {cache:"no-store", signal});
    const {url} = await config.json();
    if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url)) throw new Error("Offline");
    return url + "/chat";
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
        if (event.type === "step") update(event);
        if (event.type === "final") return event;
      }
    }
  }

  function ask(text, update) {
    var controller = new AbortController();
    var timer = setTimeout(() => controller.abort(), 90000);
    return endpoint(controller.signal).then(url => fetch(url, {
      redirect: "error",
      signal: controller.signal,
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/x-ndjson" },
      body: JSON.stringify({ text: text, conversation: conversation })
    })).then(function (res) {
      const response = res.headers.get("Content-Type")?.includes("application/x-ndjson")
        ? readStream(res, event => {
            clearTimeout(timer);
            timer = setTimeout(() => controller.abort(), 90000);
            update(event);
          })
        : res.json().then(data => ({code:res.status, data}));
      return response.then(function ({code, data}) {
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

  function inspectTurn(trace, debug) {
    const details = document.createElement("details");
    details.className = "cot";
    const count = trace.steps.length;
    details.append(element("summary", "Reasoning · " + count + (count === 1 ? " step" : " steps")));
    details.append(element("code", trace.status), element("p", trace.summary));
    const list = document.createElement("ol");
    for (const line of trace.steps) list.append(element("li", line));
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
    const pending = document.createElement("details");
    pending.className = "cot live";
    const label = element("summary", "Reasoning · Waiting for the first step…");
    const list = document.createElement("ol");
    const raw = document.createElement("details");
    const pre = document.createElement("pre");
    raw.append(element("summary", "Debug · Live .pellk steps"), pre);
    pending.append(label, list);
    if (privateView) pending.append(raw);
    const events = [];
    function update(event) {
      events.push(event);
      const follow = list.scrollHeight - list.clientHeight - list.scrollTop < 10;
      const followRaw = pre.scrollHeight - pre.clientHeight - pre.scrollTop < 10;
      label.textContent = "Reasoning · " + events.length + (events.length === 1 ? " step" : " steps") + " · Live";
      list.append(element("li", event.text));
      if (privateView) pre.append(JSON.stringify(event.raw, null, 2) + "\n");
      if (follow) list.scrollTop = list.scrollHeight;
      if (followRaw) pre.scrollTop = pre.scrollHeight;
    }
    landed.then(function () {
      log.appendChild(pending);
      log.scrollTop = log.scrollHeight;
    });
    log.setAttribute("aria-busy", "true");
    const reply = ask(text, update).finally(() => log.removeAttribute("aria-busy"));
    Promise.all([reply, landed]).then(function ([result]) {
      const expanded = pending.open;
      const position = list.scrollTop;
      const top = log.scrollTop;
      if (!result.trace && events.length) {
        result.trace = {status:"interrupted", summary:"Connection lost. Only received steps are shown.",
          steps:events.map(event => event.text)};
        result.debug = {partial:true, steps:events.map(event => event.raw)};
      }
      pending.remove();
      input.disabled = false;
      form.querySelector("button").disabled = false;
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
