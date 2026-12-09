(function () {
  var form = document.querySelector(".composer");
  var input = document.querySelector("#chat-input");
  var log = document.querySelector(".chat-log");
  var hint = document.querySelector(".chat-hint");

  var CHAT_URL = "http://127.0.0.1:8766/chat";
  var UNAVAILABLE = "The model is unavailable at the moment. Try again later or email ajesterdahl@pm.me to request more direct access.";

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
    item.appendChild(body);
    log.appendChild(item);
    log.scrollTop = log.scrollHeight;
  }

  log.addEventListener("toggle", function (event) {
    if (event.target.open) log.scrollTop = log.scrollHeight;
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    if (hint) {
      hint.remove();
      hint = null;
    }
    var label = document.getElementById("chat-label");
    if (label) {
      label.hidden = true;
      form.closest(".chat").setAttribute("aria-label", "Chat");
      form.closest(".chat").removeAttribute("aria-labelledby");
    }
    addMessage("user", text);
    input.value = "";
    input.style.height = "auto";
    input.disabled = true;
    form.querySelector("button").disabled = true;
    var pending = document.createElement("p");
    pending.className = "chat-hint";
    pending.textContent = "…";
    log.appendChild(pending);
    log.scrollTop = log.scrollHeight;
    ask(text).then(function (result) {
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
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
})();
