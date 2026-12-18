/*!
 * Engineerak AI Tutor — drop-in chat drawer (no dependencies).
 * Load once per page:
 *   <script src="/tutor/engineerak-tutor.js" data-endpoint="/api/tutor" data-daily-limit="10" defer></script>
 * Public API (window.EngineerakTutor):
 *   open({ lang?, context? })            open the drawer (optionally with lesson/sheet context)
 *   close()
 *   setContext(context)                  update the active lesson/sheet/question context
 *   setVisible(bool)                     show/hide the floating launcher (e.g. hide on admin pages)
 *   explainWrong({ lang?, context })     open + ask "why is my answer wrong?"
 *   explainStep({ lang?, context })      open + ask to explain the current drawing step
 *   remaining()                          messages left today in this browser
 * Calls made before the script loads can be queued in window.__ekTutorQ = [["open", {...}], ...]
 * Declarative: <button data-ek-tutor="explain-wrong" data-ek-context='{"question":"..."}'>
 */
(function () {
  "use strict";
  if (window.EngineerakTutor && window.EngineerakTutor.__ready) return;

  // ---------- config ----------
  var scriptEl =
    document.currentScript ||
    document.querySelector('script[src*="engineerak-tutor.js"]');
  var cfg = Object.assign(
    { endpoint: "/api/tutor", dailyLimit: 10, launcher: true },
    window.EngineerakTutorConfig || {}
  );
  if (scriptEl) {
    if (scriptEl.dataset.endpoint) cfg.endpoint = scriptEl.dataset.endpoint;
    if (scriptEl.dataset.dailyLimit) cfg.dailyLimit = parseInt(scriptEl.dataset.dailyLimit, 10) || cfg.dailyLimit;
    if (scriptEl.dataset.launcher === "false") cfg.launcher = false;
  }

  // ---------- i18n ----------
  var T = {
    en: {
      title: "Engineerak AI",
      subtitle: "Your drawing tutor, step by step",
      placeholder: "Ask about this question or step…",
      send: "Send",
      close: "Close",
      open: "Ask Engineerak AI",
      typing: "Thinking…",
      left: function (n, max) { return n + " of " + max + " messages left today"; },
      limitTitle: function (n) { return "That's all " + n + " questions for today 🎯"; },
      limitBody: function (t) {
        return "You've used all your tutor messages for today. They reset at midnight (" + t + " left). Meanwhile, try the sheet's own explanation, replay the drawing in the step viewer, or work the next question on paper and come back tomorrow.";
      },
      welcome: "Hi! I'm **Engineerak AI**. I won't just give you answers. I'll show you *why* and help you get there yourself. Ask me about a sheet question, a drawing step, projections, sections, dimensioning…",
      ctx: "Context",
      none: "General question",
      newCtx: "New question: ",
      chips: ["Give me a hint", "Which rule applies here?", "Explain this step"],
      disclaimer: "AI can make mistakes. Check against your lesson.",
      network: "Couldn't reach the tutor. Check your connection and try again.",
      retry: "Retry",
    },
    ar: {
      title: "Engineerak AI",
      subtitle: "مدرّس الرسم بتاعك، خطوة بخطوة",
      placeholder: "اسأل عن السؤال أو الخطوة…",
      send: "إرسال",
      close: "إغلاق",
      open: "اسأل Engineerak AI",
      typing: "بيفكر…",
      left: function (n, max) { return "فاضلك " + n + " من " + max + " رسائل النهارده"; },
      limitTitle: function () { return "خلّصت أسئلة النهارده 🎯"; },
      limitBody: function (t) {
        return "استخدمت كل رسائل المساعد النهارده، وهترجع تاني بعد نص الليل (فاضل " + t + "). لحد ما ترجع، جرّب شرح الشيت نفسه، أو شغّل الرسمة في عارض الخطوات، أو حل السؤال الجاي على ورقة وارجعلنا بكرة.";
      },
      welcome: "أهلاً! أنا **Engineerak AI**. مش هديلك الإجابة على طول، هوريك *ليه* وأساعدك توصلها بنفسك. اسألني عن سؤال في شيت، خطوة في رسمة، الإسقاط، القطاعات، الأبعاد…",
      ctx: "السياق",
      none: "سؤال عام",
      newCtx: "سؤال جديد: ",
      chips: ["إديني تلميح", "أنهي قاعدة بتنطبق هنا؟", "اشرحلي الخطوة دي"],
      disclaimer: "الذكاء الاصطناعي ممكن يغلط. راجع على الدرس.",
      network: "مش قادرين نوصل للمساعد. اتأكد من النت وجرّب تاني.",
      retry: "جرّب تاني",
    },
  };

  function detectLang() {
    var html = document.documentElement;
    var l = (html.getAttribute("lang") || "").toLowerCase();
    if (l.indexOf("ar") === 0 || html.getAttribute("dir") === "rtl") return "ar";
    return "en";
  }

  // ---------- daily cap (localStorage, per browser, resets at local midnight) ----------
  var USAGE_KEY = "ek_tutor_usage_v1";
  var memUsage = null; // fallback if storage is blocked
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function readUsage() {
    var u = null;
    try { u = JSON.parse(localStorage.getItem(USAGE_KEY) || "null"); } catch (e) { u = memUsage; }
    if (!u || u.date !== today()) u = { date: today(), count: 0 };
    return u;
  }
  function bumpUsage() {
    var u = readUsage();
    u.count += 1;
    memUsage = u;
    try { localStorage.setItem(USAGE_KEY, JSON.stringify(u)); } catch (e) {}
    return u;
  }
  function remaining() { return Math.max(0, cfg.dailyLimit - readUsage().count); }
  function timeToMidnight() {
    var now = new Date();
    var m = new Date(now); m.setHours(24, 0, 0, 0);
    var mins = Math.max(1, Math.round((m - now) / 60000));
    var h = Math.floor(mins / 60), mm = mins % 60;
    return h ? h + "h " + mm + "m" : mm + "m";
  }

  // ---------- tiny safe markdown ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  }
  function md(text) {
    var lines = String(text).replace(/\r/g, "").split("\n");
    var out = [], list = null;
    function closeList() { if (list) { out.push("</" + list + ">"); list = null; } }
    lines.forEach(function (raw) {
      var line = raw.trim();
      var ul = /^[-*•]\s+(.*)$/.exec(line);
      var ol = /^\d+[.)]\s+(.*)$/.exec(line);
      if (ul || ol) {
        var type = ul ? "ul" : "ol";
        if (list !== type) { closeList(); out.push("<" + type + ">"); list = type; }
        out.push("<li>" + inline((ul || ol)[1]) + "</li>");
      } else if (!line) {
        closeList();
      } else {
        closeList();
        var h = /^#{1,4}\s+(.*)$/.exec(line);
        var lab = /^\*\*[^*]{1,40}:\*\*/.test(line) ? ' class="lab"' : "";
        out.push(h ? "<p><strong>" + inline(h[1]) + "</strong></p>" : "<p" + lab + ">" + inline(line) + "</p>");
      }
    });
    closeList();
    return out.join("");
  }

  // ---------- styles (inside shadow DOM; theme via CSS variables on :root) ----------
  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box}",
    ".root{--acc:var(--orange,#e8590c);--c-bg:var(--bg,#f7f5ef);--c-fg:var(--fg,#16181d);--mut:var(--fg-muted,#5b6170);--line:var(--line-soft,#cfcbbf);--c-grid:var(--grid,#e9e5da);",
    "font-family:var(--font-stack,system-ui),system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.6;color:var(--c-fg)}",
    /* launcher: sits above the mobile tab bar (56px + border) */
    ".launcher{position:fixed;inset-inline-end:16px;bottom:16px;z-index:2147483000;display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:0 16px;border:2px solid var(--c-fg);border-radius:0;background:var(--acc);color:#16181d;font:inherit;font-weight:600;cursor:pointer;box-shadow:4px 4px 0 var(--c-fg);transition:transform .12s,box-shadow .12s}",
    ".launcher:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--c-fg)}",
    ".launcher:focus-visible,.x:focus-visible,.chip:focus-visible,.send:focus-visible,.retry:focus-visible{outline:3px solid var(--c-fg);outline-offset:2px}",
    ".launcher .mark{font-weight:700;letter-spacing:.04em}",
    ".launcher.hidden{display:none}",
    ".backdrop{position:fixed;inset:0;background:rgba(18,20,25,.45);z-index:2147483001;opacity:0;pointer-events:none;transition:opacity .2s}",
    ".open .backdrop{opacity:1;pointer-events:auto}",
    ".drawer{position:fixed;top:0;bottom:0;inset-inline-end:0;width:min(420px,100vw);height:100dvh;z-index:2147483002;display:flex;flex-direction:column;background-color:var(--c-bg);",
    "background-image:linear-gradient(var(--c-grid) 1px,transparent 1px),linear-gradient(90deg,var(--c-grid) 1px,transparent 1px);background-size:48px 48px;",
    "border-inline-start:2px solid var(--c-fg);transform:translateX(105%);transition:transform .22s ease;visibility:hidden}",
    "[dir=rtl] .drawer{transform:translateX(-105%)}",
    ".open .drawer{transform:none;visibility:visible}",
    "header{flex-shrink:0;display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:2px solid var(--c-fg);background:var(--c-bg)}",
    ".logo{font-weight:700;letter-spacing:.08em;font-size:16px}.logo b{color:var(--acc)}",
    ".badge{font-size:14px;font-weight:700;color:#16181d;background:var(--acc);padding:0 6px;margin-inline-start:8px;letter-spacing:0}",
    ".sub{font-size:14px;color:var(--mut)}",
    ".x{margin-inline-start:auto;width:44px;height:44px;border:2px solid var(--c-fg);border-radius:0;background:transparent;color:var(--c-fg);font:inherit;font-size:20px;cursor:pointer}",
    ".x:hover{background:var(--c-fg);color:var(--c-bg)}",
    ".ctx{flex-shrink:0;margin:12px 16px 0;padding:8px 12px;border:2px dashed var(--mut);font-size:14px;color:var(--mut);background:var(--c-bg)}",
    ".ctx strong{color:var(--c-fg);font-weight:600}",
    ".msgs{flex:1;min-height:0;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px}",
    ".m{max-width:92%;padding:10px 14px;border:2px solid var(--c-fg);background:var(--c-bg);word-wrap:break-word;overflow-wrap:anywhere}",
    ".m p{margin:0 0 8px}.m p:last-child{margin:0}.m ul,.m ol{margin:4px 0 8px;padding-inline-start:22px}",
    ".m code{background:var(--c-grid);padding:0 4px;font-size:.92em}",
    ".m strong{font-weight:700}",
    /* the three tutor sections get the site's orange 'tip' bar */
    ".m p.lab{border-inline-start:4px solid var(--acc);padding-inline-start:10px}",
    ".m.user{align-self:flex-end;background:var(--acc);color:#16181d}",
    ".m.sys{align-self:center;max-width:100%;font-size:14px;color:var(--mut);background:transparent;border:0;padding:0}",
    ".m.err{border-color:var(--acc);border-style:dashed}",
    ".m.limit{border-width:4px;border-color:var(--acc)}",
    ".retry{margin-top:8px;min-height:44px;font:inherit;font-weight:600;color:var(--c-fg);background:transparent;border:2px solid var(--c-fg);padding:0 16px;cursor:pointer}",
    ".retry:hover{background:var(--c-fg);color:var(--c-bg)}",
    ".typing{display:inline-flex;gap:5px;align-items:center;min-height:24px}.typing i{width:8px;height:8px;background:var(--acc);animation:b 1s infinite}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}",
    "@keyframes b{0%,80%,100%{opacity:.25}40%{opacity:1}}",
    ".chips{flex-shrink:0;display:flex;gap:8px;flex-wrap:wrap;padding:0 16px 8px}",
    ".chip{min-height:44px;font:inherit;font-size:14px;color:var(--c-fg);background:var(--c-bg);border:2px solid var(--c-fg);padding:0 12px;cursor:pointer}",
    ".chip:hover:not(:disabled){background:var(--c-fg);color:var(--c-bg)}",
    "form{flex-shrink:0;display:flex;gap:8px;padding:12px 16px 4px;border-top:2px solid var(--c-fg);background:var(--c-bg)}",
    "textarea{flex:1;resize:none;min-height:48px;max-height:120px;font:inherit;color:var(--c-fg);background:var(--c-bg);border:2px solid var(--c-fg);border-radius:0;padding:10px 12px;outline:none}",
    "textarea:focus{border-color:var(--acc);box-shadow:0 0 0 2px var(--acc)}",
    "textarea::placeholder{color:var(--mut)}",
    ".send{min-width:72px;min-height:48px;font:inherit;font-weight:600;color:#16181d;background:var(--acc);border:2px solid var(--c-fg);border-radius:0;padding:0 16px;cursor:pointer}",
    ".send:hover:not(:disabled){background:var(--c-fg);color:var(--c-bg)}",
    ".send:disabled,.chip:disabled{opacity:.4;cursor:not-allowed}",
    "footer{flex-shrink:0;display:flex;justify-content:space-between;gap:8px;padding:4px 16px 12px;font-size:14px;line-height:1.4;color:var(--mut);background:var(--c-bg)}",
    ".left.low{color:var(--c-fg);font-weight:700}",
    "@media (max-width:767px){.launcher{bottom:calc(72px + env(safe-area-inset-bottom))}}",
    "@media (max-width:520px){.drawer{width:100vw;border:0}.launcher .lbl{display:none}.launcher{width:48px;padding:0;justify-content:center}}",
    "@media print{:host{display:none!important}}",
    "@media (prefers-reduced-motion:reduce){.drawer,.backdrop,.launcher{transition:none}.typing i{animation:none;opacity:.8}}"
  ].join("");

  // ---------- state ----------
  var state = {
    visible: true,
    lang: detectLang(),
    context: {},
    ctxKey: "",
    history: [], // {role, content}
    busy: false,
    isOpen: false,
    lastRequest: null,
  };

  // ---------- DOM ----------
  var host = document.createElement("div");
  host.id = "engineerak-tutor";
  var shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML =
    '<style>' + CSS + '</style>' +
    '<div class="root">' +
    '<button class="launcher" type="button" part="launcher"><span class="mark" aria-hidden="true">AI</span><span class="lbl"></span></button>' +
    '<div class="backdrop"></div>' +
    '<section class="drawer" role="dialog" aria-modal="false" aria-labelledby="ek-t">' +
    '<header><div><div id="ek-t" class="logo">ENGINEER<b>AK</b><span class="badge">AI</span></div><div class="sub"></div></div>' +
    '<button class="x" type="button">×</button></header>' +
    '<div class="ctx"></div>' +
    '<div class="msgs" aria-live="polite"></div>' +
    '<div class="chips"></div>' +
    '<form><textarea rows="1" maxlength="1000"></textarea><button class="send" type="submit"></button></form>' +
    '<footer><span class="left"></span><span class="disc"></span></footer>' +
    '</section></div>';

  var $ = function (s) { return shadow.querySelector(s); };
  var root = $(".root"), launcher = $(".launcher"), msgs = $(".msgs"), ta = $("textarea"),
      sendBtn = $(".send"), chipsEl = $(".chips"), ctxEl = $(".ctx");

  function t() { return T[state.lang] || T.en; }

  function applyLang() {
    var L = t();
    root.setAttribute("dir", state.lang === "ar" ? "rtl" : "ltr");
    root.setAttribute("lang", state.lang);
    $(".lbl").textContent = L.open;
    launcher.setAttribute("aria-label", L.open);
    $(".sub").textContent = L.subtitle;
    $(".x").setAttribute("aria-label", L.close);
    ta.placeholder = L.placeholder;
    sendBtn.textContent = L.send;
    $(".disc").textContent = L.disclaimer;
    chipsEl.innerHTML = "";
    L.chips.forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.textContent = c;
      b.addEventListener("click", function () { send(c); });
      chipsEl.appendChild(b);
    });
    renderContext();
    renderLeft();
  }

  function renderContext() {
    var c = state.context || {}, L = t();
    var label = c.title || "";
    var q = c.step ? " · " + (typeof c.step === "object" ? "Step " + (c.step.n || "") : c.step) : "";
    ctxEl.innerHTML = "";
    var s = document.createElement("strong"); s.textContent = L.ctx + ": ";
    ctxEl.appendChild(s);
    ctxEl.appendChild(document.createTextNode(label ? label + q : L.none));
  }

  function renderLeft() {
    var n = remaining(), el = $(".left");
    el.textContent = t().left(n, cfg.dailyLimit);
    el.classList.toggle("low", n <= 3);
    var blocked = n <= 0 || state.busy;
    sendBtn.disabled = blocked;
    shadow.querySelectorAll(".chip").forEach(function (b) { b.disabled = blocked; });
  }

  function scrollDown() { msgs.scrollTop = msgs.scrollHeight; }

  function addMsg(kind, html) {
    var d = document.createElement("div");
    d.className = "m " + kind;
    d.innerHTML = html;
    msgs.appendChild(d);
    scrollDown();
    return d;
  }

  function showLimit() {
    var L = t();
    addMsg("limit", "<p><strong>" + esc(L.limitTitle(cfg.dailyLimit)) + "</strong></p><p>" + esc(L.limitBody(timeToMidnight())) + "</p>");
  }

  function ensureWelcome() {
    if (!msgs.childElementCount) addMsg("bot", md(t().welcome));
  }

  // ---------- open / close ----------
  function open(opts) {
    opts = opts || {};
    if (opts.lang === "ar" || opts.lang === "en") state.lang = opts.lang;
    else state.lang = detectLang();
    if (opts.context) setContext(opts.context);
    applyLang();
    root.classList.add("open");
    state.isOpen = true;
    syncLauncher();
    ensureWelcome();
    setTimeout(function () { try { ta.focus({ preventScroll: true }); } catch (e) {} }, 260);
  }
  function syncLauncher() {
    launcher.classList.toggle("hidden", !(cfg.launcher && state.visible) || state.isOpen);
  }
  function close() {
    root.classList.remove("open");
    state.isOpen = false;
    syncLauncher();
  }
  function setVisible(v) {
    state.visible = !!v;
    if (!state.visible && state.isOpen) close();
    syncLauncher();
  }

  function contextKey(c) {
    c = c || {};
    return [c.pageType, c.title, c.question, c.step && (c.step.n || c.step)].join("|");
  }

  function setContext(ctx) {
    ctx = ctx && typeof ctx === "object" ? ctx : {};
    var key = contextKey(ctx);
    if (key !== state.ctxKey) {
      // new question/lesson: start a fresh thread so old turns don't confuse the model
      if (state.history.length) {
        var label = ctx.title || "";
        addMsg("sys", esc(t().newCtx + (label || t().none)));
      }
      state.history = [];
      state.ctxKey = key;
    }
    state.context = ctx;
    renderContext();
  }

  // ---------- networking ----------
  function request(payload, userText) {
    if (remaining() <= 0) { showLimit(); renderLeft(); return; }
    state.busy = true;
    state.lastRequest = { payload: payload, userText: userText };
    renderLeft();
    var typing = addMsg("bot", '<span class="typing" aria-label="' + esc(t().typing) + '"><i></i><i></i><i></i></span>');

    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 30000);

    fetch(cfg.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined,
    })
      .then(function (r) {
        return r.json().catch(function () { return { ok: false, error: { code: "ai_error" } }; });
      })
      .then(function (data) {
        typing.remove();
        if (data && data.ok) {
          bumpUsage();
          if (userText) state.history.push({ role: "user", content: userText });
          state.history.push({ role: "assistant", content: data.reply });
          state.history = state.history.slice(-6);
          addMsg("bot", md(data.reply));
          if (remaining() <= 0) showLimit();
        } else {
          var code = data && data.error && data.error.code;
          var msg = (data && data.error && data.error.message) || t().network;
          var el = addMsg("bot err", "<p>" + esc(msg) + "</p>");
          if (code !== "quota_exhausted" && code !== "bad_request" && code !== "forbidden_origin") addRetry(el);
        }
      })
      .catch(function () {
        typing.remove();
        addRetry(addMsg("bot err", "<p>" + esc(t().network) + "</p>"));
      })
      .then(function () {
        clearTimeout(timer);
        state.busy = false;
        renderLeft();
      });
  }

  function addRetry(el) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "retry"; b.textContent = t().retry;
    b.addEventListener("click", function () {
      if (state.busy || !state.lastRequest) return;
      el.remove();
      request(state.lastRequest.payload, state.lastRequest.userText);
    });
    el.appendChild(b);
  }

  function send(text) {
    text = String(text || "").trim();
    if (!text || state.busy) return;
    if (remaining() <= 0) { showLimit(); return; }
    addMsg("user", md(text));
    var messages = state.history.concat([{ role: "user", content: text }]);
    request({ lang: state.lang, mode: "chat", context: state.context, messages: messages }, text);
  }

  function explain(mode, opts) {
    opts = opts || {};
    open({ lang: opts.lang, context: opts.context });
    if (state.busy) return;
    if (remaining() <= 0) { showLimit(); return; }
    var c = state.context || {};
    var label =
      mode === "explain_wrong"
        ? (state.lang === "ar" ? "ليه إجابتي غلط؟" : "Why is my answer wrong?") + (c.studentAnswer ? " (" + c.studentAnswer + ")" : "")
        : state.lang === "ar" ? "اشرحلي الخطوة دي" : "Explain this step";
    addMsg("user", "<p>" + esc(label) + "</p>");
    // history empty → the Worker writes the full question in the student's language
    var userText = label;
    request({ lang: state.lang, mode: mode, context: c, messages: state.history.slice() }, userText);
  }

  // ---------- events ----------
  launcher.addEventListener("click", function () { open(); });
  $(".x").addEventListener("click", close);
  $(".backdrop").addEventListener("click", close);
  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var v = ta.value; ta.value = ""; autosize();
    send(v);
  });
  ta.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $("form").requestSubmit ? $("form").requestSubmit() : $("form").dispatchEvent(new Event("submit"));
    }
  });
  function autosize() { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; }
  ta.addEventListener("input", autosize);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && state.isOpen) close(); });

  // Declarative triggers: data-ek-tutor="open|explain-wrong|explain-step" + data-ek-context='{json}'
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-ek-tutor]") : null;
    if (!el) return;
    var ctx = {};
    try { ctx = JSON.parse(el.getAttribute("data-ek-context") || "{}"); } catch (err) {}
    var lang = el.getAttribute("data-ek-lang") || undefined;
    var action = el.getAttribute("data-ek-tutor");
    e.preventDefault();
    if (action === "explain-wrong") explain("explain_wrong", { lang: lang, context: ctx });
    else if (action === "explain-step") explain("explain_step", { lang: lang, context: ctx });
    else open({ lang: lang, context: ctx });
  });

  // Keep the drawer in sync if the site switches language while open
  new MutationObserver(function () {
    var l = detectLang();
    if (l !== state.lang && !state.busy) { state.lang = l; applyLang(); }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "dir"] });

  function mount() {
    document.body.appendChild(host);
    syncLauncher();
    applyLang();
  }
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);

  // ---------- public API ----------
  var api = {
    __ready: true,
    open: open,
    close: close,
    setContext: function (c) { setContext(c); },
    setVisible: setVisible,
    explainWrong: function (o) { explain("explain_wrong", o); },
    explainStep: function (o) { explain("explain_step", o); },
    remaining: remaining,
    config: cfg,
  };
  window.EngineerakTutor = api;

  // drain calls queued before load
  var q = window.__ekTutorQ || [];
  window.__ekTutorQ = { push: function (call) { run(call); } };
  function run(call) {
    if (!call || !api[call[0]]) return;
    try { api[call[0]](call[1]); } catch (e) { console.error(e); }
  }
  for (var i = 0; i < q.length; i++) run(q[i]);
  window.dispatchEvent(new CustomEvent("engineerak-tutor:ready"));
})();
