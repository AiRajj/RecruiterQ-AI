"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { PACKS, detectRole, getHealthcarePack } = require("../healthcare-packs.js");
const { generateInterview, buildMarkdownSummary, SAMPLE } = require("../generator.js");

const mustAsk = (i) => i.sections.find((s) => s.id === "must-ask").lines.map((l) => l.text);

test("detects each role from common job titles", () => {
  const cases = {
    "Registered Nurse — ICU": "rn", "Travel RNs": "rn", "LVN - Clinic": "lpn",
    "Licensed Practical Nurse": "lpn", "CNA (nights)": "cna",
    "Certified Nursing Assistant": "cna", "CT Tech": "allied",
    "Respiratory Therapist": "allied", "Account Manager": null, "CRNA": null
  };
  for (const [title, expected] of Object.entries(cases)) {
    assert.equal(detectRole(title, ""), expected, title);
  }
});

test("the title wins over colleagues named in the job description", () => {
  assert.equal(detectRole("CNA", "Reports to the RN and LPN."), "cna");
});

test("ambiguous text returns no pack instead of guessing", () => {
  assert.equal(detectRole("RN or LPN", ""), null);
  assert.equal(detectRole("", "Works with RNs and CNAs."), null);
  assert.equal(getHealthcarePack("auto", "", ""), null);
});

test("unit detection separates OR from the word or", () => {
  assert.equal(getHealthcarePack("auto", "RN - OR", "").unitLabel, "Operating room");
  assert.equal(getHealthcarePack("rn", "RN days or nights", "").unitLabel, null);
});

test("every pack and unit produces complete, unique lines", () => {
  for (const [key, pack] of Object.entries(PACKS)) {
    for (const unit of [null, ...pack.units]) {
      const result = getHealthcarePack(key, unit ? unit.aliases[0] : "", "");
      assert.equal(result.unitLabel, unit ? unit.label : null);
      const texts = result.lines.map((l) => l.text);
      assert.equal(new Set(texts).size, texts.length);
      assert.ok(result.lines.every((l) => l.text && l.note));
      assert.match(texts.join(" "), /licence|registry/);
      assert.match(texts.join(" "), /shifts/i);
      assert.match(texts.join(" "), /BLS/);
    }
  }
});

test("manual choice overrides detection, none disables, bad values auto-detect", () => {
  assert.equal(getHealthcarePack("cna", "Registered Nurse", "").key, "cna");
  assert.equal(getHealthcarePack("none", "Registered Nurse", ""), null);
  assert.equal(getHealthcarePack("constructor", "Registered Nurse", "").key, "rn");
});

test("the script uses the pack, drops the duplicate licence question, stays bounded", () => {
  const interview = generateInterview(SAMPLE);
  const lines = mustAsk(interview);
  assert.equal(interview.meta.healthcarePack, "RN · ICU / critical care");
  assert.ok(lines.some((l) => /compact/.test(l)));
  assert.ok(lines.some((l) => /ventilator/.test(l)));
  assert.ok(!lines.some((l) => /^Which licences, certifications/.test(l)));
  assert.ok(lines.length <= 17, "got " + lines.length);
  assert.match(buildMarkdownSummary(interview, {}), /Question pack: RN/);
});

test("packs never leak into other interview types", () => {
  const interview = generateInterview({ ...SAMPLE, interviewType: "screening", healthcareRole: "rn" });
  assert.equal(interview.meta.healthcarePack, null);
  assert.ok(!mustAsk(interview).some((l) => /compact/.test(l)));
});

test("without a pack, the general licence question is kept", () => {
  const interview = generateInterview({ ...SAMPLE, healthcareRole: "none" });
  assert.ok(mustAsk(interview).some((l) => /^Which licences, certifications/.test(l)));
});
