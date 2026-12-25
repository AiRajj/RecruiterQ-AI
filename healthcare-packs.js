/*
 * RecruiterQ-AI — US healthcare question packs (RN, LPN/LVN, CNA, Allied).
 *
 * Pure data + detection, no DOM and no network. Works as a classic browser
 * script (window.RecruiterQHealthcarePacks, loaded before generator.js) and
 * as a CommonJS module for Node.
 *
 * Questions stick to licence, certification, shift, and unit experience. They
 * deliberately avoid health status, vaccination history, pregnancy, age, and
 * family plans; those belong to the facility's compliance process, not here.
 */
(function (global) {
  "use strict";

  var COMPACT_NOTE = "Knockout check. Verify on Nursys or with the state board; do not rely on the resume. ";

  var NURSE_SHIFT = [
    { text: "Which shifts and lengths have you worked recently, and which will you commit to for this role: days, nights, 8s, 10s, or 12s?",
      note: "Shift fit. Get a clear yes or no on the actual schedule, including weekends and holidays." },
    { text: "What patient ratio are you used to, and what was the heaviest assignment you carried safely?",
      note: "Listen for: real numbers, the unit they relate to, and when they asked for help." }
  ];

  // Unit alias lists are lower case; `caps` abbreviations are matched
  // case-sensitively and in the role title only ("OR" vs the word "or").
  var RN_UNITS = [
    { key: "icu", label: "ICU / critical care",
      aliases: ["icu", "micu", "sicu", "cvicu", "critical care", "intensive care"],
      questions: [
        { text: "Which drips, ventilator settings, and devices do you manage independently, and which would you want a refresher on?",
          note: "Listen for: named drips and devices (e.g. CRRT, arterial lines), with honest limits." },
        { text: "Tell me about a patient who deteriorated on your shift. What did you notice first, and what did you do?",
          note: "Listen for: early recognition, escalation, and closed-loop communication." }
      ] },
    { key: "ed", label: "Emergency",
      aliases: ["emergency department", "emergency room", "emergency nurse", "trauma"], caps: ["ED", "ER"],
      questions: [
        { text: "What trauma level and daily volume was your last ED, and how much triage did you do?",
          note: "Listen for: trauma level, volume, and formal triage training." },
        { text: "Your rooms are full and a possible stroke and a chest pain arrive together. Talk me through your first ten minutes.",
          note: "Listen for: prioritisation, protocol activation, and asking for help early." }
      ] },
    { key: "ld", label: "Labor & delivery",
      aliases: ["labor and delivery", "labor & delivery", "l&d", "obstetrics", "postpartum"],
      questions: [
        { text: "How many deliveries a month did your unit handle, and do you circulate or scrub C-sections?",
          note: "Listen for: volume, high-risk exposure, and C-section role." },
        { text: "Describe a fetal strip that worried you. What did you do, and who did you call?",
          note: "Listen for: fetal monitoring competence and prompt escalation." }
      ] },
    { key: "or", label: "Operating room",
      aliases: ["operating room", "perioperative", "circulating nurse", "circulator"], caps: ["OR"],
      questions: [
        { text: "Do you circulate, scrub, or both, and which service lines are you strongest in?",
          note: "Listen for: specific specialties and typical case load." },
        { text: "What do you do when a surgical count is off and the surgeon wants to close?",
          note: "Listen for: stopping, recounting, and following policy under pressure." }
      ] },
    { key: "medsurg", label: "Med-Surg / Telemetry",
      aliases: ["med-surg", "med surg", "medsurg", "medical-surgical", "medical surgical", "telemetry", "step-down", "stepdown", "pcu"],
      questions: [
        { text: "How do you plan a shift with a full assignment plus an admission and a discharge?",
          note: "Listen for: a repeatable system, delegation, and charting as they go." },
        { text: "Are you comfortable reading telemetry strips, and which cardiac drips have you managed?",
          note: "Listen for: rhythm recognition and unit limits on drips." }
      ] },
    { key: "ltc", label: "Long-term care / SNF",
      aliases: ["long-term care", "long term care", "ltc", "snf", "skilled nursing", "nursing home", "rehab"],
      questions: [
        { text: "How many residents did you cover, and did you supervise LPNs or CNAs?",
          note: "Listen for: census numbers and charge or supervisory experience." },
        { text: "A resident has a change in condition overnight and the provider is off site. What do you do?",
          note: "Listen for: assessment, clear provider call, family notification, and documentation." }
      ] }
  ];

  var LPN_UNITS = [
    { key: "ltc", label: "Long-term care / SNF", aliases: RN_UNITS[5].aliases,
      questions: [
        { text: "How many residents were on your med pass, and how did you keep it accurate and on time?",
          note: "Listen for: census numbers, the rights of medication administration, and handling interruptions." },
        { text: "Tell me about a time you noticed a change in a resident's condition. What did you report, and to whom?",
          note: "Listen for: timely, specific reporting to the RN or provider." }
      ] },
    { key: "clinic", label: "Clinic / outpatient",
      aliases: ["clinic", "outpatient", "physician office", "ambulatory"],
      questions: [
        { text: "How many patients a day did you room, and what procedures did you assist with?",
          note: "Listen for: pace, injections, and provider support." }
      ] },
    { key: "medsurg", label: "Med-Surg / hospital",
      aliases: RN_UNITS[4].aliases.concat(["hospital", "acute care"]),
      questions: [
        { text: "How was work divided between you and the RN on your hospital unit?",
          note: "Listen for: a clear understanding of assessment, IV push, and care-plan limits." }
      ] }
  ];

  var CNA_UNITS = [
    { key: "ltc", label: "Long-term care / SNF", aliases: RN_UNITS[5].aliases.concat(["assisted living", "memory care"]),
      questions: [
        { text: "How many residents did you usually have, and how did you get everyone's care done with dignity?",
          note: "Listen for: real numbers, routines, and respect for residents." },
        { text: "How do you respond when a resident with dementia refuses care or becomes upset?",
          note: "Listen for: patience, redirection, trying again later, and telling the nurse." }
      ] },
    { key: "hospital", label: "Hospital / acute care",
      aliases: ["hospital", "acute care", "icu", "telemetry", "med-surg", "med surg"], caps: ["ED", "ER"],
      questions: [
        { text: "Which tasks did you do on your hospital unit: vitals, glucose checks, sitter duty, transport?",
          note: "Listen for: tasks they were trained and signed off to do." }
      ] }
  ];

  // For Allied, the "unit" is the discipline, and it also identifies the role.
  var ALLIED_UNITS = [
    { key: "respiratory", label: "Respiratory therapy",
      aliases: ["respiratory therapist", "respiratory therapy", "rrt", "crt"],
      questions: [
        { text: "Are you an RRT or CRT, and which ventilators and patient groups (adult, paediatric, neonatal) have you managed?",
          note: "Verify the credential with NBRC and the state licence. Listen for: named equipment." }
      ] },
    { key: "imaging", label: "Imaging",
      aliases: ["radiologic technologist", "radiology technologist", "rad tech", "x-ray tech", "ct tech", "ct technologist", "mri tech", "mri technologist", "sonographer", "ultrasound tech", "mammographer"],
      questions: [
        { text: "Which modalities are you registered in, which equipment have you used, and how many exams do you do per shift?",
          note: "Verify with ARRT or ARDMS, plus the state licence where one applies." }
      ] },
    { key: "therapy", label: "Rehab therapy",
      aliases: ["physical therapist", "physical therapy", "pta", "occupational therapist", "occupational therapy", "cota", "speech language pathologist", "speech-language pathologist", "slp"],
      questions: [
        { text: "Which settings have you treated in, and what productivity standard and caseload were you held to?",
          note: "Listen for: setting-specific numbers. For assistants, ask how supervision worked." }
      ] },
    { key: "surgtech", label: "Surgical technology",
      aliases: ["surgical technologist", "surgical tech", "surg tech", "scrub tech"],
      questions: [
        { text: "Which specialties do you scrub independently, and do you take call?",
          note: "Verify certification (e.g. NBSTSA). Listen for: service lines and call response time." }
      ] },
    { key: "lab", label: "Laboratory",
      aliases: ["medical laboratory scientist", "medical laboratory technician", "medical technologist", "lab tech", "phlebotomist", "phlebotomy"],
      questions: [
        { text: "Which departments or benches have you worked, and which analysers or draw types are you confident with?",
          note: "Verify certification (e.g. ASCP) and any state licence." }
      ] }
  ];

  var PACKS = {
    rn: {
      label: "RN",
      aliases: ["rn", "registered nurse"],
      questions: [
        { text: "Which state issued your RN licence, is it a compact (multistate) licence, and when does it expire?",
          note: COMPACT_NOTE + "Confirm the licence covers the state of the assignment." },
        { text: "Has your licence ever been disciplined, restricted, or put under investigation? If so, what happened?",
          note: "Ask every candidate the same way. Record the answer and check it against the board record." },
        { text: "Which certifications are current (BLS, ACLS, PALS, NIHSS, or a specialty certification), and what are the expiry dates?",
          note: "Match against the job order. Anything expiring before or during the assignment needs a renewal date." }
      ].concat(NURSE_SHIFT),
      fallback: { text: "Which units have you worked in the last two years, and which could you float to safely?",
        note: "Listen for: recent experience in the unit you are filling, not just past exposure." },
      units: RN_UNITS,
      redFlag: { text: "Watch for: claimed unit experience with no ratios, equipment, or patient types to back it up.",
        check: "Ask for a typical shift on that unit, hour by hour." }
    },
    lpn: {
      label: "LPN / LVN",
      aliases: ["lpn", "lvn", "licensed practical nurse", "licensed vocational nurse"],
      questions: [
        { text: "Which state issued your LPN or LVN licence, is it compact (multistate), and when does it expire?",
          note: COMPACT_NOTE + "Texas and California use the title LVN." },
        { text: "Has your licence ever been disciplined, restricted, or put under investigation? If so, what happened?",
          note: "Ask every candidate the same way. Record the answer and check it against the board record." },
        { text: "Is your BLS current, and do you hold IV therapy certification? When do they expire?",
          note: "IV rules for LPNs vary by state; check the state of the assignment." },
        { text: "What were you allowed to do in your last job, and what had to go to the RN?",
          note: "Scope check. It varies by state and facility. Listen for: a clear line and comfort escalating." }
      ].concat(NURSE_SHIFT),
      fallback: { text: "Which settings have you worked in over the last two years, and which suits you best?",
        note: "Listen for: recent experience in the setting you are filling." },
      units: LPN_UNITS,
      redFlag: { text: "Watch for: describing RN-only tasks as routine LPN work.",
        check: "Ask which state and facility allowed it, and who supervised." }
    },
    cna: {
      label: "CNA",
      aliases: ["cna", "certified nursing assistant", "certified nurse assistant", "certified nurse aide", "nurse aide", "nursing assistant"],
      questions: [
        { text: "Which state's nurse aide registry are you on, is your status active, and when does it expire?",
          note: "Knockout check. Verify on the state registry, including any findings. Moving states usually needs reciprocity." },
        { text: "Is your BLS or CPR card current, and when does it expire?",
          note: "Check which card the facility accepts." },
        { text: "How do you move a patient who needs two people when nobody is free to help?",
          note: "Safety check. The right answer is to wait or get help, never to lift alone." },
        { text: "Which shifts can you commit to, including weekends and holidays, and how do you get to work?",
          note: "Shift fit and reliability. Confirm the actual schedule." },
        { text: "What patient load are you used to on a typical shift?",
          note: "Listen for: real numbers and the setting they relate to." }
      ],
      fallback: { text: "Have you worked mostly in hospitals, nursing homes, or home care, and what did a normal shift look like?",
        note: "Listen for: hands-on care described in detail." },
      units: CNA_UNITS,
      redFlag: { text: "Watch for: frequent no-shows or unexplained short stints, or tasks outside CNA scope.",
        check: "Ask about attendance and who assigned the task." }
    },
    allied: {
      label: "Allied health",
      aliases: ["allied health", "allied"],
      questions: [
        { text: "Which state licence and national registration do you hold for your discipline, and when does each expire?",
          note: "Knockout check. Not every state licenses every discipline; verify with the state and the registry." },
        { text: "Has any licence or registration ever been disciplined, restricted, or lapsed? If so, what happened?",
          note: "Ask every candidate the same way and check the answer against the record." },
        { text: "Which other certifications are current, including BLS, and what are the expiry dates?",
          note: "Match against the job order." },
        { text: "Which shifts, weekends, and on-call cover will you commit to?",
          note: "Shift fit. Confirm call frequency and response time if the job needs it." }
      ],
      fallback: { text: "What is your discipline, and what does your typical daily caseload look like?",
        note: "Listen for: settings, equipment, and volume." },
      units: ALLIED_UNITS,
      redFlag: { text: "Watch for: \"registry eligible\" presented as registered.",
        check: "Ask for the credential number and exam date." }
    }
  };

  var ORDER = ["rn", "lpn", "cna", "allied"];

  function hasPhrase(text, phrase, caseSensitive) {
    var escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Optional plural "s", so "RNs" and "sonographers" match.
    return new RegExp("(^|[^A-Za-z0-9])" + escaped + "s?([^A-Za-z0-9]|$)", caseSensitive ? "" : "i").test(text);
  }

  function anyPhrase(text, phrases, caseSensitive) {
    return (phrases || []).some(function (p) { return hasPhrase(text, p, caseSensitive); });
  }

  function rolesIn(text) {
    return ORDER.filter(function (key) {
      return anyPhrase(text, PACKS[key].aliases) ||
        (key === "allied" && ALLIED_UNITS.some(function (u) { return anyPhrase(text, u.aliases); }));
    });
  }

  /*
   * Work out the role from the title, then the job description. Job
   * descriptions often name colleagues ("reports to the RN"), so an ambiguous
   * match returns null instead of guessing.
   */
  function detectRole(roleTitle, jobDescription) {
    var inTitle = rolesIn(String(roleTitle || ""));
    if (inTitle.length) return inTitle.length === 1 ? inTitle[0] : null;
    var inJob = rolesIn(String(jobDescription || ""));
    return inJob.length === 1 ? inJob[0] : null;
  }

  function detectUnit(roleKey, roleTitle, jobDescription) {
    var title = String(roleTitle || "");
    var job = String(jobDescription || "");
    var units = PACKS[roleKey].units;
    var inTitle = units.filter(function (u) {
      return anyPhrase(title, u.aliases) || anyPhrase(title, u.caps, true);
    });
    if (inTitle.length) return inTitle[0];
    var inJob = units.filter(function (u) { return anyPhrase(job, u.aliases); });
    return inJob.length === 1 ? inJob[0] : null;
  }

  /*
   * choice: "auto" (default), "none", or a PACKS key.
   * Returns null, or { key, label, unitLabel, lines: [{text, note}], redFlag }.
   */
  function getHealthcarePack(choice, roleTitle, jobDescription) {
    if (choice === "none") return null;
    var key = Object.prototype.hasOwnProperty.call(PACKS, choice)
      ? choice : detectRole(roleTitle, jobDescription);
    if (!key) return null;
    var pack = PACKS[key];
    var unit = detectUnit(key, roleTitle, jobDescription);
    var lines = pack.questions.map(function (q) {
      return { text: q.text, note: pack.label + " pack. " + q.note };
    }).concat((unit ? unit.questions : [pack.fallback]).map(function (q) {
      return { text: q.text, note: pack.label + (unit ? " · " + unit.label : "") + ". " + q.note };
    }));
    return {
      key: key,
      label: pack.label,
      unitLabel: unit ? unit.label : null,
      lines: lines,
      redFlag: { text: pack.redFlag.text, note: pack.redFlag.check }
    };
  }

  var api = { PACKS: PACKS, detectRole: detectRole, getHealthcarePack: getHealthcarePack };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.RecruiterQHealthcarePacks = api;
})(typeof window !== "undefined" ? window : globalThis);
