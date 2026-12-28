/* NextMove India website chatbot. No API key, no server, stores nothing. */
(function () {
  "use strict";

  var FORM_URL = "https://nextmoveindia.org/#demo-form";
  var COUNSEL_URL = "https://nextmoveindia.org/child-counseling.html";
  var WHATSAPP = "https://wa.me/919682420506?text=";
  var BOTTOM = 16; // px from bottom on pages without other floating buttons

  // Edit answers here. k = words or phrases that trigger the answer.
  var TOPICS = [
    { id: "fees", k: ["fee", "fees", "price", "cost", "charge", "charges", "how much", "kitna", "kitni", "paisa", "फीस", "शुल्क"],
      a: "Fees depend on group or 1-on-1 classes and the programme duration. Our counsellor shares the full fee structure after your free demo class." },
    { id: "demo", k: ["demo", "trial", "free class", "book", "enroll", "enrol", "admission", "register", "registration", "join", "डेमो", "एडमिशन"],
      a: "The demo class is free: a live 30-minute online session with a teacher, with no payment or commitment. Slots depend on batch availability." },
    { id: "age", k: ["age", "ages", "years old", "year old", "saal", "umar", "batch for", "उम्र"],
      a: "Speaking programmes are for ages 3 to 17:\n• 3–5: Tiny Talkers Phonics Club\n• 6–8: Smart Speakers Story World\n• 9–12: Young Leaders Academy\n• 13–17: Elite Anchors & Influencers\nAI classes are for ages 5–17, and Hindi is for all ages." },
    { id: "courses", k: ["course", "courses", "program", "programs", "programme", "what do you teach", "offer", "classes do you", "कोर्स"],
      a: "We offer spoken English and phonics, public speaking and personality development, AI learning, Hindi language, a separate Online School, and child counselling." },
    { id: "speaking", k: ["spoken english", "english", "phonics", "public speaking", "speaking", "anchoring", "anchor", "debate", "shy", "confidence", "personality", "अंग्रेजी"],
      a: "Our live online speaking classes use storytelling, presentations, debates and games, in batches grouped by age. Group and 1-on-1 formats are available." },
    { id: "ai", k: ["ai", "artificial intelligence", "prompt", "coding"],
      a: "AI Learning is for ages 5–17 and covers AI literacy, prompt writing, creative projects, critical thinking, privacy and responsible use." },
    { id: "hindi", k: ["hindi course", "hindi class", "hindi classes", "learn hindi", "hindi language", "hindi", "हिंदी", "हिन्दी"],
      a: "The online Hindi course is for all ages, beginner to advanced: speaking, listening, reading, writing, vocabulary and grammar." },
    { id: "school", k: ["school", "online school", "academic", "cbse", "nursery", "pre-school", "preschool", "class 8"],
      a: "NextMove Online School covers Pre-School to Class 8. We teach live; enrolment and academic documents go through partner schools. Please confirm the partner school and records before enrolling." },
    { id: "counsel", k: ["counsel", "counselling", "counseling", "counsellor", "guidance", "349"],
      a: "A child counselling session is ₹349. It discusses your child's interests, learning preferences and development goals. It is educational guidance, not a clinical or IQ assessment." },
    { id: "timing", k: ["timing", "timings", "time", "schedule", "how many classes", "days", "weekend", "समय"],
      a: "Speaking classes run about 3 times a week. Exact slots depend on the batch. Our office is open Monday to Saturday, 9am–7pm IST." },
    { id: "mode", k: ["online", "offline", "centre", "center", "location", "address", "where are you", "outside india", "abroad"],
      a: "Classes are live online, so you can join from home, including from outside India. Share your country and time zone so we can check timings." },
    { id: "format", k: ["group", "one to one", "1-on-1", "one on one", "individual", "batch size"],
      a: "We offer both group and 1-on-1 classes." },
    { id: "safety", k: ["safe", "safety", "parent", "parents", "watch", "recording", "attend"],
      a: "Parents are welcome to sit with their child during any live class. No unknown attendees are permitted. Recordings depend on availability and permissions." },
    { id: "contact", k: ["contact", "phone", "number", "call", "email", "whatsapp", "talk to", "संपर्क"],
      a: "Phone / WhatsApp: +91 96824 20506\nEmail: info@nextmoveindia.org\nHours: Mon–Sat, 9am–7pm IST" }
  ];

  var GREETING = "Hello! Ask me about NextMove India's courses, ages, fees or the free demo class.";

  function norm(s) {
    return " " + s.toLowerCase().replace(/[?!.,;:'"()]/g, " ").replace(/\s+/g, " ").trim() + " ";
  }

  function match(question) {
    var q = norm(question);
    var scored = TOPICS.map(function (t) {
      var score = 0;
      t.k.forEach(function (k) {
        var hit = /[^\x00-\x7f]/.test(k) ? q.indexOf(k) > -1 : q.indexOf(" " + k + " ") > -1;
        if (hit) score += k.split(" ").length;
      });
      return { t: t, s: score };
    }).filter(function (x) { return x.s > 0; });
    scored.sort(function (a, b) { return b.s - a.s; });
    var ids = scored.map(function (x) { return x.t.id; });
    // Skip the general answer when a more specific one also matched.
    var general = { counsel: "fees", school: "mode" };
    Object.keys(general).forEach(function (id) {
      if (ids.indexOf(id) > -1) scored = scored.filter(function (x) { return x.t.id !== general[id]; });
    });
    return scored.slice(0, 2).map(function (x) { return x.t; });
  }

  if (typeof module !== "undefined") { module.exports = { match: match }; return; }

  var css = "#nmi-btn{position:fixed;right:16px;bottom:" + BOTTOM + "px;z-index:99999;border:0;border-radius:30px;padding:13px 18px;font:600 15px system-ui,sans-serif;color:#fff;cursor:pointer;background:linear-gradient(135deg,#FF6B35,#E91E63);box-shadow:0 4px 14px rgba(0,0,0,.25)}" +
    "#nmi-box{position:fixed;right:16px;bottom:16px;z-index:100000;width:350px;max-width:calc(100vw - 32px);height:500px;max-height:calc(100vh - 32px);display:none;flex-direction:column;background:#fff;color:#222;border-radius:16px;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,.3);font:14px/1.45 system-ui,sans-serif}" +
    "#nmi-head{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;color:#fff;font-weight:700;background:linear-gradient(135deg,#FF6B35,#E91E63)}" +
    "#nmi-close{background:none;border:0;color:#fff;font-size:22px;cursor:pointer}" +
    "#nmi-log{flex:1;overflow-y:auto;padding:12px;background:#FFF8F0}" +
    ".nmi-m{max-width:88%;margin:0 0 10px;padding:9px 12px;border-radius:12px;white-space:pre-line;background:#fff;border:1px solid #FFE0C2}" +
    ".nmi-u{margin-left:auto;background:#FFE3D3}" +
    ".nmi-a{display:block;margin-top:8px;padding:8px;border-radius:8px;text-align:center;text-decoration:none;font-weight:600;background:#FF6B35;color:#fff!important}" +
    ".nmi-w{background:#128C4A}" +
    "#nmi-chips{display:flex;gap:6px;overflow-x:auto;padding:8px 10px}" +
    "#nmi-chips button{flex:none;border:1px solid #FF6B35;background:#fff;color:#C2410C;border-radius:20px;padding:5px 11px;cursor:pointer}" +
    "#nmi-form{display:flex;gap:6px;padding:10px;border-top:1px solid #eee}" +
    "#nmi-in{flex:1;min-width:0;padding:9px;border:1px solid #ccc;border-radius:8px;font-size:16px;color:#222;background:#fff}" +
    "#nmi-send{border:0;border-radius:8px;padding:0 14px;background:#E91E63;color:#fff;font-weight:600;cursor:pointer}";

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var a in attrs) e.setAttribute(a, attrs[a]);
    if (text) e.textContent = text;
    return e;
  }

  function init() {
    document.head.appendChild(el("style", {}, css));
    var btn = el("button", { id: "nmi-btn", type: "button" }, "💬 Ask us");
    var box = el("div", { id: "nmi-box", role: "dialog", "aria-label": "NextMove India chat" });
    var head = el("div", { id: "nmi-head" }, "NextMove India Assistant");
    var close = el("button", { id: "nmi-close", type: "button", "aria-label": "Close chat" }, "×");
    var log = el("div", { id: "nmi-log", "aria-live": "polite" });
    var chips = el("div", { id: "nmi-chips" });
    var form = el("form", { id: "nmi-form" });
    var input = el("input", { id: "nmi-in", placeholder: "Type your question…", "aria-label": "Your question", maxlength: "300" });
    head.appendChild(close);
    form.appendChild(input);
    form.appendChild(el("button", { id: "nmi-send", type: "submit" }, "Send"));
    [head, log, chips, form].forEach(function (n) { box.appendChild(n); });
    // Stack with the site's WhatsApp/Instagram buttons where a page has them.
    var stack = document.querySelector(".floating-btns");
    if (stack) {
      btn.style.cssText = "position:static;align-self:flex-end";
      stack.insertBefore(btn, stack.firstChild);
    } else {
      var bar = document.querySelector(".mobile-lead-bar");
      btn.style.bottom = (bar && bar.offsetHeight ? bar.offsetHeight + 12 : 16) + "px";
      document.body.appendChild(btn);
    }
    document.body.appendChild(box);

    function say(text, mine) {
      var m = el("div", { "class": "nmi-m" + (mine ? " nmi-u" : "") }, text);
      log.appendChild(m);
      log.scrollTop = log.scrollHeight;
      return m;
    }

    function link(parent, label, href, cls) {
      if (href === FORM_URL && document.getElementById("demo-form")) href = "#demo-form";
      var a = el("a", { "class": "nmi-a " + (cls || ""), href: href }, label);
      if (cls) { a.target = "_blank"; a.rel = "noopener"; }
      else a.addEventListener("click", function () { toggle(false); });
      parent.appendChild(a);
    }

    function answer(q) {
      say(q, true);
      var found = match(q);
      var m = say(found.length
        ? found.map(function (t) { return t.a; }).join("\n\n")
        : "I don't have that answer yet. Send your question to our team on WhatsApp, or fill the form and we'll get back to you.");
      if (!found.length) link(m, "Ask on WhatsApp", WHATSAPP + encodeURIComponent("Hi! " + q), "nmi-w");
      if (found.some(function (t) { return t.id === "counsel"; })) link(m, "Book counselling (₹349)", COUNSEL_URL);
      link(m, "📝 Fill the free demo form", FORM_URL);
      log.scrollTop = m.offsetTop - log.offsetTop - 8;
    }

    function toggle(open) {
      box.style.display = open ? "flex" : "none";
      btn.style.visibility = open ? "hidden" : "visible";
    }

    btn.addEventListener("click", function () { toggle(true); input.focus(); });
    close.addEventListener("click", function () { toggle(false); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (q) { input.value = ""; answer(q); }
    });
    [["Courses", "What courses do you offer?"], ["Fees", "What are the fees?"], ["Age groups", "Which age groups?"], ["Free demo", "How do I book a free demo?"], ["Contact", "Contact number"]].forEach(function (c) {
      var b = el("button", { type: "button" }, c[0]);
      b.addEventListener("click", function () { answer(c[1]); });
      chips.appendChild(b);
    });

    link(say(GREETING), "📝 Fill the free demo form", FORM_URL);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
