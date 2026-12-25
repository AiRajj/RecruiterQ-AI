/*
 * RecruiterQ-AI app shell: wires the setup form, script preview,
 * teleprompter, live notes/scorecard, localStorage, and Markdown export.
 * Generation itself lives in generator.js (pure, unit-tested).
 */
(function () {
  "use strict";

  var STORAGE_KEY = "recruiterq-ai:v1";
  var G = window.RecruiterQGenerator;

  var els = {};
  [
    "setup-form", "candidate-name", "role", "company", "interview-type",
    "healthcare-role", "healthcare-role-field", "job-description", "highlights", "status", "btn-sample", "btn-clear",
    "btn-teleprompter", "script-meta", "skill-chips", "script-sections",
    "live-notes", "strengths", "concerns", "decision",
    "btn-copy-summary", "btn-download-summary",
    "teleprompter", "tp-play", "tp-reset-timer", "tp-elapsed", "tp-speed",
    "tp-font", "tp-mirror", "tp-jump", "tp-exit", "tp-scroll", "tp-content"
  ].forEach(function (id) {
    els[id] = document.getElementById(id);
  });
  var ratingInputs = Array.prototype.slice.call(document.querySelectorAll("[data-rating]"));

  var currentInterview = null;

  /* ---------------- State ---------------- */

  function readSetup() {
    return {
      candidateName: els["candidate-name"].value,
      role: els.role.value,
      company: els.company.value,
      interviewType: els["interview-type"].value,
      healthcareRole: els["healthcare-role"].value,
      jobDescription: els["job-description"].value,
      highlights: els.highlights.value
    };
  }

  function readNotes() {
    var ratings = {};
    ratingInputs.forEach(function (input) {
      ratings[input.getAttribute("data-rating")] = Number(input.value) || 0;
    });
    return {
      liveNotes: els["live-notes"].value,
      strengths: els.strengths.value,
      concerns: els.concerns.value,
      decision: els.decision.value,
      ratings: ratings
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        setup: readSetup(),
        notes: readNotes()
      }));
    } catch (err) {
      /* Storage may be unavailable (private mode, file:// in some browsers).
         The app still works; it just will not persist. */
    }
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function applySetup(setup) {
    els["candidate-name"].value = setup.candidateName || "";
    els.role.value = setup.role || "";
    els.company.value = setup.company || "";
    els["interview-type"].value = setup.interviewType || "screening";
    els["healthcare-role"].value = setup.healthcareRole || "auto";
    els["job-description"].value = setup.jobDescription || "";
    els.highlights.value = setup.highlights || "";
  }

  function applyNotes(notes) {
    if (!notes) return;
    els["live-notes"].value = notes.liveNotes || "";
    els.strengths.value = notes.strengths || "";
    els.concerns.value = notes.concerns || "";
    els.decision.value = notes.decision || "";
    var ratings = notes.ratings || {};
    ratingInputs.forEach(function (input) {
      var key = input.getAttribute("data-rating");
      input.value = ratings[key] || 0;
      updateRatingOutput(input);
    });
  }

  function updateRatingOutput(input) {
    var out = document.getElementById(input.id + "-out");
    if (out) out.textContent = Number(input.value) > 0 ? input.value + "/5" : "—";
  }

  function setStatus(message) {
    els.status.textContent = message;
  }

  /* ---------------- Script rendering ---------------- */

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderChips(interview) {
    var chips = [];
    interview.matchedSkills.forEach(function (s) {
      chips.push('<span class="chip chip-match" title="In job description and highlights">✓ ' + escapeHtml(s.label) + "</span>");
    });
    interview.gaps.forEach(function (s) {
      chips.push('<span class="chip chip-gap" title="In job description, not in highlights — gap check added">Gap: ' + escapeHtml(s.label) + "</span>");
    });
    interview.strengths.forEach(function (s) {
      chips.push('<span class="chip chip-strength" title="In candidate highlights">★ ' + escapeHtml(s.label) + "</span>");
    });
    els["skill-chips"].innerHTML = chips.length
      ? chips.join("")
      : '<span class="chips-empty">No recognised skills detected yet — paste a fuller job description and highlights for tailored questions.</span>';
  }

  function renderScript(interview) {
    els["script-meta"].textContent =
      interview.meta.candidateName + " · " + interview.meta.role + " at " +
      interview.meta.company + " · " + interview.meta.interviewTypeLabel +
      (interview.meta.healthcarePack ? " · Pack: " + interview.meta.healthcarePack : "") +
      " · ~" + interview.meta.totalMinutes + " min · Focus: " + interview.meta.focus;

    els["script-sections"].innerHTML = interview.sections.map(function (section) {
      var items = section.lines.map(function (line) {
        return "<li><span class=\"line-text\">" + escapeHtml(line.text) + "</span>" +
          (line.note ? "<span class=\"line-note\">" + escapeHtml(line.note) + "</span>" : "") +
          "</li>";
      }).join("");
      return '<section class="script-section" id="section-' + section.id + '">' +
        '<h3 class="section-title">' + escapeHtml(section.title) +
        ' <span class="section-time">~' + section.minutes + " min</span></h3>" +
        '<ol class="script-lines">' + items + "</ol></section>";
    }).join("");

    renderChips(interview);
    renderTeleprompter(interview);
  }

  function generate(announce) {
    els["healthcare-role-field"].hidden = els["interview-type"].value !== "healthcare";
    currentInterview = G.generateInterview(readSetup());
    renderScript(currentInterview);
    saveState();
    if (announce) {
      var q = currentInterview.sections[1].lines.length;
      setStatus("Script generated locally: " + q + " must-ask questions, " +
        currentInterview.matchedSkills.length + " matched skill(s), " +
        currentInterview.gaps.length + " gap check(s). Nothing left this device.");
    }
    return currentInterview;
  }

  /* ---------------- Teleprompter ---------------- */

  var tp = {
    playing: false,
    rafId: null,
    lastTs: null,
    elapsedSeconds: 0,
    timerId: null,
    sectionOffsets: []
  };

  function renderTeleprompter(interview) {
    els["tp-content"].innerHTML = interview.sections.map(function (section) {
      var lines = section.lines.map(function (line) {
        return '<p class="tp-line">' + escapeHtml(line.text) +
          (line.note ? '<span class="tp-note">' + escapeHtml(line.note) + "</span>" : "") +
          "</p>";
      }).join("");
      return '<section class="tp-section" data-section-id="' + section.id + '">' +
        "<h3>" + escapeHtml(section.title) + " · ~" + section.minutes + " min</h3>" +
        lines + "</section>";
    }).join("");

    els["tp-jump"].innerHTML = interview.sections.map(function (section) {
      return '<option value="' + section.id + '">' + escapeHtml(section.title) + "</option>";
    }).join("");
  }

  function measureSections() {
    tp.sectionOffsets = Array.prototype.map.call(
      els["tp-content"].querySelectorAll(".tp-section"),
      function (node) {
        return { id: node.getAttribute("data-section-id"), top: node.offsetTop };
      }
    );
  }

  function formatElapsed(totalSeconds) {
    var m = Math.floor(totalSeconds / 60);
    var s = totalSeconds % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function tickTimer() {
    tp.elapsedSeconds += 1;
    els["tp-elapsed"].textContent = formatElapsed(tp.elapsedSeconds);
  }

  function scrollStep(ts) {
    if (!tp.playing) return;
    if (tp.lastTs == null) tp.lastTs = ts;
    var dt = Math.min(100, ts - tp.lastTs); // ms, clamped after tab switches
    tp.lastTs = ts;
    var speed = Number(els["tp-speed"].value) || 3; // 1..10
    var pxPerSecond = 12 + speed * 14; // ~26..152 px/s
    els["tp-scroll"].scrollTop += (pxPerSecond * dt) / 1000;

    var scroller = els["tp-scroll"];
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
      setPlaying(false);
      return;
    }
    tp.rafId = requestAnimationFrame(scrollStep);
  }

  function setPlaying(playing) {
    tp.playing = playing;
    tp.lastTs = null;
    els["tp-play"].textContent = playing ? "⏸ Pause" : "▶ Play";
    els["tp-play"].setAttribute("aria-pressed", String(playing));
    if (playing) {
      tp.rafId = requestAnimationFrame(scrollStep);
      if (!tp.timerId) tp.timerId = setInterval(tickTimer, 1000);
    } else {
      if (tp.rafId) cancelAnimationFrame(tp.rafId);
      tp.rafId = null;
      if (tp.timerId) clearInterval(tp.timerId);
      tp.timerId = null;
    }
  }

  function jumpToSection(id) {
    measureSections();
    for (var i = 0; i < tp.sectionOffsets.length; i++) {
      if (tp.sectionOffsets[i].id === id) {
        els["tp-scroll"].scrollTop = Math.max(0, tp.sectionOffsets[i].top - 24);
        els["tp-jump"].value = id;
        return;
      }
    }
  }

  function jumpBy(delta) {
    measureSections();
    var current = els["tp-scroll"].scrollTop + 40;
    var index = 0;
    tp.sectionOffsets.forEach(function (s, i) {
      if (s.top <= current) index = i;
    });
    var next = Math.min(tp.sectionOffsets.length - 1, Math.max(0, index + delta));
    if (tp.sectionOffsets[next]) jumpToSection(tp.sectionOffsets[next].id);
  }

  function openTeleprompter() {
    if (!currentInterview) generate(false);
    els.teleprompter.hidden = false;
    document.body.style.overflow = "hidden";
    els["tp-scroll"].scrollTop = 0;
    applyTpFont();
    els["tp-scroll"].focus();
  }

  function closeTeleprompter() {
    setPlaying(false);
    els.teleprompter.hidden = true;
    document.body.style.overflow = "";
    els["btn-teleprompter"].focus();
  }

  function applyTpFont() {
    els["tp-content"].style.setProperty("--tp-font-size", els["tp-font"].value + "px");
  }

  els["btn-teleprompter"].addEventListener("click", openTeleprompter);
  els["tp-exit"].addEventListener("click", closeTeleprompter);
  els["tp-play"].addEventListener("click", function () { setPlaying(!tp.playing); });
  els["tp-reset-timer"].addEventListener("click", function () {
    tp.elapsedSeconds = 0;
    els["tp-elapsed"].textContent = "00:00";
  });
  els["tp-font"].addEventListener("input", applyTpFont);
  els["tp-mirror"].addEventListener("change", function () {
    els["tp-content"].classList.toggle("mirrored", els["tp-mirror"].checked);
  });
  els["tp-jump"].addEventListener("change", function () {
    jumpToSection(els["tp-jump"].value);
  });

  document.addEventListener("keydown", function (event) {
    if (els.teleprompter.hidden) return;
    var tag = (event.target && event.target.tagName) || "";
    var inField = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";

    if (event.key === "Escape") {
      event.preventDefault();
      closeTeleprompter();
      return;
    }
    if (inField) return; // let sliders/selects keep their arrow keys

    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      setPlaying(!tp.playing);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      els["tp-scroll"].scrollTop += 140;
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      els["tp-scroll"].scrollTop -= 140;
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      jumpBy(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      jumpBy(-1);
    }
  });

  /* ---------------- Export ---------------- */

  function summaryMarkdown() {
    if (!currentInterview) generate(false);
    return G.buildMarkdownSummary(currentInterview, readNotes());
  }

  els["btn-copy-summary"].addEventListener("click", function () {
    var md = summaryMarkdown();
    function done() { setStatus("Interview summary copied as Markdown."); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = md;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); }
      catch (err) { setStatus("Copy failed in this browser — use Download .md instead."); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(md).then(done, fallback);
    } else {
      fallback();
    }
  });

  els["btn-download-summary"].addEventListener("click", function () {
    var md = summaryMarkdown();
    var name = (currentInterview.meta.candidateName || "candidate")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "candidate";
    var blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "interview-summary-" + name + ".md";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    setStatus("Interview summary downloaded as Markdown.");
  });

  /* ---------------- Wiring ---------------- */

  els["setup-form"].addEventListener("submit", function (event) {
    event.preventDefault();
    generate(true);
  });

  // Regenerate (debounced) as the recruiter edits, so the script stays live.
  var regenTimer = null;
  ["candidate-name", "role", "company", "interview-type", "healthcare-role", "job-description", "highlights"]
    .forEach(function (id) {
      els[id].addEventListener("input", function () {
        clearTimeout(regenTimer);
        regenTimer = setTimeout(function () { generate(false); }, 350);
      });
    });

  ["live-notes", "strengths", "concerns", "decision"].forEach(function (id) {
    els[id].addEventListener("input", saveState);
    els[id].addEventListener("change", saveState);
  });
  ratingInputs.forEach(function (input) {
    input.addEventListener("input", function () {
      updateRatingOutput(input);
      saveState();
    });
  });

  els["btn-sample"].addEventListener("click", function () {
    applySetup(G.SAMPLE);
    generate(true);
    setStatus("Sample data loaded (Priya Sharma, ICU nurse). Edit anything — the script updates live.");
  });

  els["btn-clear"].addEventListener("click", function () {
    try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ignore */ }
    applySetup({ interviewType: "screening" });
    applyNotes({ ratings: {} });
    ratingInputs.forEach(updateRatingOutput);
    generate(false);
    setStatus("Saved data cleared from this browser.");
  });

  /* ---------------- Init ---------------- */

  var saved = loadState();
  if (saved && saved.setup && (saved.setup.candidateName || saved.setup.jobDescription)) {
    applySetup(saved.setup);
    applyNotes(saved.notes);
    generate(false);
    setStatus("Restored your last interview setup and notes from this browser.");
  } else {
    applySetup(G.SAMPLE);
    generate(false);
    setStatus("Sample interview loaded so you can try the teleprompter straight away. Replace it with your candidate whenever you're ready.");
  }
})();
