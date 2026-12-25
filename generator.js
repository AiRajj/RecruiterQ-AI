/*
 * RecruiterQ-AI — local, rule-based interview generation.
 *
 * This module is deliberately dependency-free and environment-agnostic:
 * it works as a classic browser script (window.RecruiterQGenerator) and as a
 * CommonJS module for Node tests. No network, API key, or backend is used.
 * The "AI-style" output is deterministic templates + keyword matching, and
 * the UI labels it as such.
 */
(function (global) {
  "use strict";

  // Browser: healthcare-packs.js is loaded first. Node: required directly.
  var PACKS_API = typeof module !== "undefined" && module.exports
    ? require("./healthcare-packs.js")
    : global.RecruiterQHealthcarePacks;

  var INTERVIEW_TYPES = {
    screening: {
      label: "Screening",
      minutes: 30,
      focus: "motivation, basic fit, availability, and logistics",
      openingTone: "warm and efficient",
      coreQuestions: [
        "Walk me through your background in about two minutes, focusing on what is most relevant to this role.",
        "What attracted you to this role and to {company} specifically?",
        "What does your ideal next role look like, and how does this one compare?",
        "What are your salary expectations, notice period, and earliest start date?",
        "Are there any constraints we should know about — location, travel, shifts, or work authorisation?"
      ]
    },
    technical: {
      label: "Technical",
      minutes: 60,
      focus: "depth of craft, problem-solving, and evidence of shipped work",
      openingTone: "curious and peer-to-peer",
      coreQuestions: [
        "Tell me about the most technically challenging project you have worked on. What made it hard?",
        "How do you decide between building something yourself and using an existing tool or library?",
        "Describe a production issue you owned end to end. How did you find the root cause?",
        "How do you keep quality high when deadlines are tight?",
        "What is something you have changed your mind about technically in the last year?"
      ]
    },
    behavioural: {
      label: "Behavioural",
      minutes: 45,
      focus: "past behaviour as a predictor: ownership, conflict, and growth",
      openingTone: "open and unhurried",
      coreQuestions: [
        "Tell me about a time you disagreed with a manager or teammate. How did you handle it?",
        "Describe a time you failed at something important. What did you learn and change afterwards?",
        "Give an example of when you had to deliver with incomplete information.",
        "Tell me about feedback that was hard to hear. What did you do with it?",
        "When have you gone beyond your role to help a team succeed?"
      ]
    },
    healthcare: {
      label: "Healthcare",
      minutes: 45,
      focus: "patient safety, clinical judgement, credentials, and compassion under pressure",
      openingTone: "calm, respectful, and safety-first",
      coreQuestions: [
        "Walk me through your clinical experience and the patient populations you have cared for most.",
        "Describe a time you spotted a patient-safety risk. What did you do, and who did you escalate to?",
        "How do you handle a distressed patient or family member while keeping care on track?",
        "Tell me about a difficult shift. How did you prioritise when everything felt urgent?",
        "Which licences, certifications, and compliance training do you currently hold, and when do they expire?"
      ]
    },
    sales: {
      label: "Sales",
      minutes: 45,
      focus: "pipeline discipline, discovery skill, resilience, and numbers",
      openingTone: "energetic and direct",
      coreQuestions: [
        "Walk me through your last four quarters: target, attainment, and what drove the result.",
        "Describe your discovery process. What questions do you ask before you ever pitch?",
        "Tell me about a deal you lost late. What would you do differently?",
        "How do you build pipeline when inbound is quiet?",
        "Give an example of handling a tough price or competitor objection."
      ]
    }
  };

  /*
   * Skill dictionary: keyword -> a tailored question and what to listen for.
   * Matching is whole-word / phrase based on the job description and the
   * candidate highlights, so questions only appear when the text earns them.
   */
  var SKILLS = [
    { key: "react", aliases: ["react", "reactjs"], label: "React",
      question: "You mentioned React — how do you structure state and components in a larger React app, and where has that approach hurt you?",
      listenFor: "Concrete trade-offs (local vs. global state, rendering performance), not just library names." },
    { key: "javascript", aliases: ["javascript", "js", "es6"], label: "JavaScript",
      question: "Where do you lean on modern JavaScript features day to day, and how do you guard against async bugs?",
      listenFor: "Promises/async error handling, testing habits, and awareness of runtime pitfalls." },
    { key: "typescript", aliases: ["typescript", "ts"], label: "TypeScript",
      question: "How strict are you with TypeScript types in practice, and when do you deliberately relax them?",
      listenFor: "Pragmatism: strict where it pays, escape hatches used consciously." },
    { key: "node", aliases: ["node", "node.js", "nodejs", "express"], label: "Node.js",
      question: "Tell me about an API you built with Node.js — how did you handle validation, errors, and observability?",
      listenFor: "Input validation, structured errors/logging, and failure-mode thinking." },
    { key: "python", aliases: ["python", "django", "flask", "fastapi"], label: "Python",
      question: "What have you built in Python recently, and how do you test and package it for production?",
      listenFor: "Testing, dependency management, and deployment awareness." },
    { key: "sql", aliases: ["sql", "postgres", "postgresql", "mysql"], label: "SQL / databases",
      question: "Describe a slow query or data-model problem you solved. How did you diagnose it?",
      listenFor: "EXPLAIN plans, indexing reasoning, and data-integrity care." },
    { key: "aws", aliases: ["aws", "amazon web services", "s3", "lambda", "ec2"], label: "AWS",
      question: "Which AWS services have you run in production, and how do you think about cost and failure in that setup?",
      listenFor: "Specific services with reasons, plus cost/reliability awareness." },
    { key: "cloud", aliases: ["azure", "gcp", "google cloud", "cloud"], label: "Cloud platforms",
      question: "How have you designed for reliability in the cloud — backups, regions, and recovery?",
      listenFor: "Recovery tested in practice, not just architecture diagrams." },
    { key: "docker", aliases: ["docker", "containers", "containerisation", "containerization"], label: "Docker / containers",
      question: "How do you use containers in your workflow, from local development to production?",
      listenFor: "Image hygiene, environment parity, and debugging approach." },
    { key: "kubernetes", aliases: ["kubernetes", "k8s"], label: "Kubernetes",
      question: "What has operating Kubernetes taught you the hard way?",
      listenFor: "Real incidents, resource limits, and rollout/rollback discipline." },
    { key: "testing", aliases: ["testing", "unit tests", "tdd", "qa", "automation testing"], label: "Testing / QA",
      question: "What does your testing strategy look like, and what do you deliberately not test?",
      listenFor: "A risk-based pyramid, not 100%-coverage theatre." },
    { key: "data", aliases: ["data analysis", "analytics", "excel", "power bi", "tableau", "reporting"], label: "Data / reporting",
      question: "Tell me about a decision that changed because of analysis you produced.",
      listenFor: "Clear question framing, honest uncertainty, and stakeholder impact." },
    { key: "machine-learning", aliases: ["machine learning", "ml", "ai", "llm", "nlp"], label: "AI / ML",
      question: "Where have you applied AI or ML in a real product, and how did you evaluate whether it actually worked?",
      listenFor: "Evaluation metrics, failure cases, and guardrails — not demo talk." },
    { key: "leadership", aliases: ["leadership", "led a team", "managed a team", "mentoring", "team lead"], label: "Leadership",
      question: "Tell me about someone you helped grow. What did you actually do, week to week?",
      listenFor: "Specific coaching actions and honest reflection on their own role." },
    { key: "stakeholders", aliases: ["stakeholder", "stakeholders", "cross-functional", "clients"], label: "Stakeholder management",
      question: "Describe a time stakeholders wanted conflicting things. How did you resolve it?",
      listenFor: "Trade-off framing and communication, not just escalation." },
    { key: "communication", aliases: ["communication", "presentation", "public speaking"], label: "Communication",
      question: "How do you explain a complex topic to a non-specialist audience?",
      listenFor: "Structure, checking understanding, and adapting to the listener." },
    { key: "crm", aliases: ["crm", "salesforce", "hubspot", "pipedrive"], label: "CRM",
      question: "How do you keep your CRM pipeline honest, and what does your weekly forecast routine look like?",
      listenFor: "Hygiene habits and forecast accuracy they can evidence." },
    { key: "negotiation", aliases: ["negotiation", "closing", "quota", "pipeline", "prospecting"], label: "Sales execution",
      question: "Walk me through how you qualify a deal in or out early.",
      listenFor: "Disqualification discipline and multi-threading, not hope." },
    { key: "nursing", aliases: ["nursing", "nurse", "rn", "clinical", "ward", "icu", "emergency"], label: "Clinical practice",
      question: "Which clinical settings are you most confident in, and where would you want support in your first months?",
      listenFor: "Self-awareness about scope of practice and escalation." },
    { key: "patient-care", aliases: ["patient care", "patients", "compassion", "bedside"], label: "Patient care",
      question: "Tell me about a patient interaction that stayed with you. What did it teach you?",
      listenFor: "Empathy with professional boundaries and reflection." },
    { key: "compliance", aliases: ["compliance", "hipaa", "gdpr", "safeguarding", "audit", "regulation"], label: "Compliance",
      question: "How do you stay current with compliance requirements in your area, and what do you do when process and speed conflict?",
      listenFor: "Safety/compliance wins, with a sensible escalation path." },
    { key: "healthcare-recruiting", aliases: ["healthcare recruiting", "nurse staffing", "credentialing", "locum"], label: "Healthcare staffing",
      question: "How do you verify credentials and keep candidates compliant before placement?",
      listenFor: "Checklists, expiry tracking, and zero shortcuts on verification." },
    { key: "recruiting", aliases: ["recruiting", "recruitment", "sourcing", "talent acquisition", "hiring"], label: "Recruiting",
      question: "How do you source and engage candidates who are not actively looking?",
      listenFor: "Personalised outreach, persistence with respect, and funnel metrics." },
    { key: "marketing", aliases: ["marketing", "seo", "content", "social media", "campaigns"], label: "Marketing",
      question: "Which campaign are you proudest of, and how did you know it worked?",
      listenFor: "Attribution honesty and iteration based on evidence." },
    { key: "support", aliases: ["customer support", "customer success", "support tickets", "onboarding"], label: "Customer support / success",
      question: "Tell me about an unhappy customer you turned around.",
      listenFor: "Ownership, clear next steps, and follow-through." },
    { key: "agile", aliases: ["agile", "scrum", "kanban", "sprint"], label: "Agile delivery",
      question: "What does a healthy sprint look like to you, and what do you do when scope creeps?",
      listenFor: "Estimation honesty and protecting focus." },
    { key: "security", aliases: ["security", "authentication", "oauth", "penetration"], label: "Security",
      question: "How do you build security into your work rather than bolting it on?",
      listenFor: "Threat thinking proportionate to the product." }
  ];

  var PROBES = [
    { text: "Can you give me a specific example of that?", why: "Moves from general claims to evidence." },
    { text: "What was your personal contribution, versus the team's?", why: "Separates ownership from proximity." },
    { text: "What was the measurable result?", why: "Tests impact and honesty about numbers." },
    { text: "What was the hardest part, and what would you do differently now?", why: "Reveals reflection and growth." },
    { text: "Who else was involved, and how did you work with them?", why: "Surfaces collaboration style." },
    { text: "What did you learn from that experience?", why: "Checks learning agility." }
  ];

  var RED_FLAGS = [
    { text: "Vague answers with no concrete examples after two probes.", check: "Ask once more for a specific situation; note if it stays abstract." },
    { text: "Blaming previous employers or teammates for every setback.", check: "Ask what their own part in it was." },
    { text: "Claims that do not match the resume timeline or scope.", check: "Gently reconcile dates, titles, and team size." },
    { text: "No questions about the role, team, or company at the end.", check: "Invite questions explicitly; note genuine curiosity vs. none." },
    { text: "Evasiveness on notice period, availability, or work authorisation.", check: "Pin down specifics before closing." },
    { text: "Over-claiming skills that collapse under one follow-up.", check: "Use the tailored questions; depth should survive one probe." }
  ];

  function clean(value, fallback) {
    var text = String(value == null ? "" : value).trim().replace(/\s+/g, " ");
    return text || fallback;
  }

  function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function containsAlias(haystack, alias) {
    // Whole-word/phrase match; keeps "ai" from matching "said", etc.
    var pattern = new RegExp("(^|[^a-z0-9])" + escapeRegExp(alias) + "([^a-z0-9]|$)", "i");
    return pattern.test(haystack);
  }

  /*
   * Find recognised skills in a blob of text.
   * Returns [{ key, label }] in dictionary order, de-duplicated.
   */
  function extractKeywords(text) {
    var haystack = " " + String(text || "").toLowerCase() + " ";
    var found = [];
    SKILLS.forEach(function (skill) {
      var hit = skill.aliases.some(function (alias) {
        return containsAlias(haystack, alias);
      });
      if (hit) found.push({ key: skill.key, label: skill.label });
    });
    return found;
  }

  function skillByKey(key) {
    for (var i = 0; i < SKILLS.length; i++) {
      if (SKILLS[i].key === key) return SKILLS[i];
    }
    return null;
  }

  function fill(template, vars) {
    return template.replace(/\{(\w+)\}/g, function (_, name) {
      return vars[name] != null ? vars[name] : "{" + name + "}";
    });
  }

  function firstName(fullName) {
    var parts = clean(fullName, "").split(" ");
    return parts[0] || "there";
  }

  /*
   * Generate a complete interview script.
   * input: { candidateName, role, company, interviewType, healthcareRole,
   *          jobDescription, highlights }
   * Returns { meta, sections: [{ id, title, minutes, lines: [{text, note}] }],
   *           matchedSkills, gaps }
   */
  function generateInterview(input) {
    input = input || {};
    var typeKey = INTERVIEW_TYPES[input.interviewType] ? input.interviewType : "screening";
    var type = INTERVIEW_TYPES[typeKey];
    var vars = {
      candidate: clean(input.candidateName, "the candidate"),
      firstName: firstName(input.candidateName),
      role: clean(input.role, "this role"),
      company: clean(input.company, "our company")
    };

    var jdSkills = extractKeywords(input.jobDescription);
    var highlightSkills = extractKeywords(input.highlights);
    var highlightKeys = {};
    highlightSkills.forEach(function (s) { highlightKeys[s.key] = true; });
    var jdKeys = {};
    jdSkills.forEach(function (s) { jdKeys[s.key] = true; });

    // Skills in both JD and highlights = verify depth.
    // Skills only in the JD = gaps to probe honestly.
    // Skills only in highlights = strengths to explore.
    var matched = jdSkills.filter(function (s) { return highlightKeys[s.key]; });
    var gaps = jdSkills.filter(function (s) { return !highlightKeys[s.key]; });
    var strengths = highlightSkills.filter(function (s) { return !jdKeys[s.key]; });

    var opening = [
      { text: "Hi " + vars.firstName + ", thanks for making time today. I'm glad we get to talk about the " + vars.role + " role at " + vars.company + ".", note: "Tone: " + type.openingTone + "." },
      { text: "Quick roadmap: I'll ask about your background and experience, we'll dig into a few areas from the role, and I'll leave time at the end for your questions. This should take about " + type.minutes + " minutes.", note: "Setting expectations lowers candidate anxiety and improves answer quality." },
      { text: "I'll be taking notes as we go so I can represent you accurately afterwards — nothing you say here is a trick question.", note: "Explain note-taking before you start typing." },
      { text: "To start: what should I know about you that your resume doesn't show?", note: "Warm-up that often surfaces motivation and personality." }
    ];

    var mustAsk = type.coreQuestions.map(function (q) {
      return { text: fill(q, vars), note: "Core " + type.label.toLowerCase() + " question — focus: " + type.focus + "." };
    });

    // A role pack replaces the generic licence question (the last core one)
    // and trims keyword questions so the script still fits the time budget.
    var pack = typeKey === "healthcare"
      ? PACKS_API.getHealthcarePack(input.healthcareRole, input.role, input.jobDescription)
      : null;
    var limits = pack ? { matched: 2, gaps: 2, strengths: 1 } : { matched: 4, gaps: 3, strengths: 2 };
    if (pack) {
      mustAsk = [mustAsk[0]].concat(pack.lines, mustAsk.slice(1, -1));
    }

    matched.slice(0, limits.matched).forEach(function (s) {
      var skill = skillByKey(s.key);
      mustAsk.push({
        text: skill.question,
        note: "Tailored: " + s.label + " appears in both the job description and the candidate highlights. Listen for: " + skill.listenFor
      });
    });

    gaps.slice(0, limits.gaps).forEach(function (s) {
      var skill = skillByKey(s.key);
      mustAsk.push({
        text: "The role leans on " + s.label + ", which I didn't see highlighted in your background. Where have you touched it, and how would you get up to speed?",
        note: "Gap check: " + s.label + " is in the job description but not the highlights. Listen for: " + skill.listenFor
      });
    });

    strengths.slice(0, limits.strengths).forEach(function (s) {
      var skill = skillByKey(s.key);
      mustAsk.push({
        text: skill.question,
        note: "Strength to explore: " + s.label + " is in the candidate highlights. Listen for: " + skill.listenFor
      });
    });

    if (!jdSkills.length && !highlightSkills.length) {
      mustAsk.push({
        text: "Which parts of the " + vars.role + " role play most to your strengths, and which would stretch you?",
        note: "No recognised keywords in the job description or highlights yet — paste more detail for tailored questions."
      });
    }

    var probes = PROBES.map(function (p) {
      return { text: p.text, note: p.why };
    });
    probes.push({
      text: "On a scale of 1–10, how strong would you rate yourself for the core skills of this role — and what would make it a 10?",
      note: "Calibration check; compare with the evidence you have heard."
    });

    var redFlags = RED_FLAGS.map(function (r) {
      return { text: "Watch for: " + r.text, note: r.check };
    });
    if (typeKey === "healthcare") {
      redFlags.push({
        text: "Watch for: any willingness to work outside scope of practice or skip credential checks.",
        note: "Non-negotiable in healthcare hiring — probe directly and document the answer."
      });
      if (pack) redFlags.push(pack.redFlag);
    }
    if (typeKey === "sales") {
      redFlags.push({
        text: "Watch for: quota claims with no territory, team size, or attainment context.",
        note: "Ask for the denominator behind every number."
      });
    }

    var closing = [
      { text: "What questions do you have for me about the role, the team, or " + vars.company + "?", note: "Leave real silence here — candidate questions are signal." },
      { text: "Is there anything about your experience we haven't covered that you want on the record?", note: "Gives the candidate a fair final word." },
      { text: "Here's what happens next: I'll share my notes with the hiring team, and you should hear from us within [timeframe]. If anything changes on your side — other offers, availability — please tell me early so I can advocate for you.", note: "Replace [timeframe] with a real commitment, then keep it." },
      { text: "Thanks again, " + vars.firstName + ". I enjoyed this conversation.", note: "End warm, whatever your private scorecard says." }
    ];

    var total = type.minutes;
    var sections = [
      { id: "opening", title: "Opening script", minutes: Math.max(3, Math.round(total * 0.1)), lines: opening },
      { id: "must-ask", title: "Must-ask questions", minutes: Math.round(total * 0.55), lines: mustAsk },
      { id: "probes", title: "Probing follow-ups", minutes: Math.round(total * 0.15), lines: probes },
      { id: "red-flags", title: "Red-flag checks", minutes: Math.round(total * 0.05), lines: redFlags },
      { id: "closing", title: "Closing script", minutes: Math.max(3, Math.round(total * 0.15)), lines: closing }
    ];

    return {
      meta: {
        candidateName: vars.candidate,
        role: vars.role,
        company: vars.company,
        interviewType: typeKey,
        interviewTypeLabel: type.label,
        healthcarePack: pack ? pack.label + (pack.unitLabel ? " · " + pack.unitLabel : "") : null,
        totalMinutes: total,
        focus: type.focus,
        generatedAt: new Date().toISOString(),
        engine: "local rule-based generator (no backend, no API key)"
      },
      sections: sections,
      matchedSkills: matched,
      gaps: gaps,
      strengths: strengths
    };
  }

  /*
   * Build a Markdown interview summary from the script + live notes/scorecard.
   * notes: { liveNotes, ratings: {communication, roleFit, problemSolving,
   *          motivation}, strengths, concerns, decision }
   */
  function buildMarkdownSummary(interview, notes) {
    notes = notes || {};
    var ratings = notes.ratings || {};
    function ratingLine(label, value) {
      var v = Number(value);
      return "- " + label + ": " + (v >= 1 && v <= 5 ? v + " / 5" : "not rated");
    }
    var lines = [];
    lines.push("# Interview summary — " + interview.meta.candidateName);
    lines.push("");
    lines.push("- Role: " + interview.meta.role + " at " + interview.meta.company);
    lines.push("- Interview type: " + interview.meta.interviewTypeLabel + " (~" + interview.meta.totalMinutes + " min)");
    if (interview.meta.healthcarePack) lines.push("- Question pack: " + interview.meta.healthcarePack);
    lines.push("- Decision: " + clean(notes.decision, "not recorded"));
    if (interview.matchedSkills.length) {
      lines.push("- Matched skills: " + interview.matchedSkills.map(function (s) { return s.label; }).join(", "));
    }
    if (interview.gaps.length) {
      lines.push("- Gaps to verify: " + interview.gaps.map(function (s) { return s.label; }).join(", "));
    }
    lines.push("");
    lines.push("## Scorecard");
    lines.push(ratingLine("Communication", ratings.communication));
    lines.push(ratingLine("Role fit / technical depth", ratings.roleFit));
    lines.push(ratingLine("Problem-solving", ratings.problemSolving));
    lines.push(ratingLine("Motivation & culture", ratings.motivation));
    lines.push("");
    function block(value) {
      var text = String(value == null ? "" : value).trim();
      return text || "_Not recorded._";
    }
    lines.push("## Strengths");
    lines.push(block(notes.strengths));
    lines.push("");
    lines.push("## Concerns");
    lines.push(block(notes.concerns));
    lines.push("");
    lines.push("## Live notes");
    lines.push(block(notes.liveNotes));
    lines.push("");
    lines.push("## Questions asked (script)");
    interview.sections.forEach(function (section) {
      lines.push("");
      lines.push("### " + section.title);
      section.lines.forEach(function (line, i) {
        lines.push((i + 1) + ". " + line.text);
      });
    });
    lines.push("");
    lines.push("---");
    lines.push("_Generated locally by RecruiterQ-AI (rule-based MVP, no backend)._");
    return lines.join("\n");
  }

  var SAMPLE = {
    candidateName: "Priya Sharma",
    role: "Registered Nurse — ICU",
    company: "TRITAL Care",
    interviewType: "healthcare",
    jobDescription: "ICU registered nurse for a busy critical-care unit. Requires strong patient care, clinical judgement, compliance with HIPAA and safeguarding standards, clear communication with families, and current nursing licence. Experience with emergency and ward settings preferred.",
    highlights: "6 years nursing experience across ICU and emergency. Known for calm patient care and mentoring junior nurses. Current RN licence, BLS/ACLS certified. Led a compliance audit that cut documentation errors."
  };

  var api = {
    INTERVIEW_TYPES: INTERVIEW_TYPES,
    SKILLS: SKILLS,
    SAMPLE: SAMPLE,
    extractKeywords: extractKeywords,
    generateInterview: generateInterview,
    buildMarkdownSummary: buildMarkdownSummary
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.RecruiterQGenerator = api;
})(typeof window !== "undefined" ? window : globalThis);
