"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  extractKeywords,
  generateInterview,
  buildMarkdownSummary,
  SAMPLE
} = require("../generator.js");

test("extractKeywords finds whole-word skills and ignores substrings", () => {
  const found = extractKeywords("Built React apps with TypeScript and Node.js APIs.");
  const keys = found.map((s) => s.key);
  assert.ok(keys.includes("react"));
  assert.ok(keys.includes("typescript"));
  assert.ok(keys.includes("node"));

  // "ai" must not match inside "said"; "rn" must not match inside "learn".
  const none = extractKeywords("She said she would learn quickly.");
  assert.equal(none.length, 0);
});

test("extractKeywords handles empty and missing input", () => {
  assert.deepEqual(extractKeywords(""), []);
  assert.deepEqual(extractKeywords(null), []);
  assert.deepEqual(extractKeywords(undefined), []);
});

test("generateInterview returns all five sections with lines", () => {
  const interview = generateInterview(SAMPLE);
  assert.deepEqual(
    interview.sections.map((s) => s.id),
    ["opening", "must-ask", "probes", "red-flags", "closing"]
  );
  for (const section of interview.sections) {
    assert.ok(section.lines.length > 0, section.id + " has lines");
    assert.ok(section.minutes > 0, section.id + " has a time budget");
    for (const line of section.lines) {
      assert.ok(line.text.trim().length > 0);
    }
  }
});

test("generateInterview personalises opening and closing", () => {
  const interview = generateInterview(SAMPLE);
  const opening = interview.sections[0].lines.map((l) => l.text).join(" ");
  assert.match(opening, /Priya/);
  assert.match(opening, /Registered Nurse/);
  assert.match(opening, /TRITAL Care/);
  const closing = interview.sections[4].lines.map((l) => l.text).join(" ");
  assert.match(closing, /what happens next/i);
});

test("matched skills, gaps, and strengths are derived from JD vs highlights", () => {
  const interview = generateInterview({
    candidateName: "Alex Dev",
    role: "Frontend Engineer",
    company: "Acme",
    interviewType: "technical",
    jobDescription: "React, TypeScript, Kubernetes and AWS experience required.",
    highlights: "Five years of React and TypeScript. Mentoring junior developers."
  });
  const matched = interview.matchedSkills.map((s) => s.key);
  const gaps = interview.gaps.map((s) => s.key);
  assert.ok(matched.includes("react"));
  assert.ok(matched.includes("typescript"));
  assert.ok(gaps.includes("kubernetes"));
  assert.ok(gaps.includes("aws"));

  const mustAsk = interview.sections[1].lines.map((l) => l.text).join("\n");
  assert.match(mustAsk, /Kubernetes/); // gap question mentions the gap skill
});

test("healthcare type adds a scope-of-practice red-flag check", () => {
  const interview = generateInterview(SAMPLE);
  const flags = interview.sections[3].lines.map((l) => l.text).join("\n");
  assert.match(flags, /scope of practice/);
  assert.equal(interview.meta.interviewTypeLabel, "Healthcare");
});

test("unknown interview type falls back to screening; blanks get defaults", () => {
  const interview = generateInterview({ interviewType: "nonsense" });
  assert.equal(interview.meta.interviewType, "screening");
  assert.equal(interview.meta.candidateName, "the candidate");
  assert.ok(interview.sections[1].lines.length >= 5);
});

test("generation is deterministic for the same input", () => {
  const a = generateInterview(SAMPLE);
  const b = generateInterview(SAMPLE);
  const strip = (x) => JSON.stringify(x.sections);
  assert.equal(strip(a), strip(b));
});

test("buildMarkdownSummary includes scorecard, notes, and script", () => {
  const interview = generateInterview(SAMPLE);
  const md = buildMarkdownSummary(interview, {
    liveNotes: "Strong clinical examples.\nAsked good questions.",
    ratings: { communication: 5, roleFit: 4, problemSolving: 4, motivation: 5 },
    strengths: "Calm under pressure",
    concerns: "Notice period is 60 days",
    decision: "Advance to final round"
  });
  assert.match(md, /^# Interview summary — Priya Sharma/m);
  assert.match(md, /Decision: Advance to final round/);
  assert.match(md, /Communication: 5 \/ 5/);
  assert.match(md, /Strong clinical examples\.\nAsked good questions\./);
  assert.match(md, /### Must-ask questions/);
});

test("buildMarkdownSummary tolerates missing notes", () => {
  const interview = generateInterview(SAMPLE);
  const md = buildMarkdownSummary(interview, {});
  assert.match(md, /not rated/);
  assert.match(md, /_Not recorded\._/);
});
