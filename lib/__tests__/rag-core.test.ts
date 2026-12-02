import assert from "node:assert/strict";
import test from "node:test";
import {
  chunkSections,
  computeBM25Scores,
  computeNextSrsSchedule,
  computeRagConfidence,
  cosineSimilarity,
  parseTextToSections,
  tokenizeText,
} from "../chunking.ts";

test("parseTextToSections preserves headings and explicit page markers", () => {
  const input = `--- Page 2 ---
# Backpropagation
Computes gradients using the chain rule.

## Vanishing Gradients
Sigmoid derivatives shrink gradients in deep networks.`;

  const sections = parseTextToSections(input);
  assert.equal(sections.length, 2);
  assert.equal(sections[0].pageNumber, 2);
  assert.equal(sections[0].sectionTitle, "Backpropagation");
  assert.equal(sections[1].sectionTitle, "Vanishing Gradients");
});

test("chunkSections splits oversized sections with overlap while keeping metadata", () => {
  const longParagraph = Array.from({ length: 45 }, (_, i) =>
    `Sentence ${i + 1}: Gradient descent updates weights iteratively based on the loss derivative.`
  ).join(" ");

  const chunks = chunkSections([
    {
      pageNumber: 3,
      sectionTitle: "Optimization",
      text: longParagraph,
    },
  ]);

  assert.ok(chunks.length >= 2, "Expected long section to split into multiple chunks");
  assert.equal(chunks[0].pageNumber, 3);
  assert.equal(chunks[0].sectionTitle, "Optimization");
  assert.ok(chunks[0].tokenEstimate > 50);
});

test("computeBM25Scores ranks exact technical terms above unrelated chunks", () => {
  const docs = [
    {
      id: "c1",
      sectionTitle: "Oxidative Phosphorylation",
      content: "NADH donates electrons to Complex I while FADH2 enters at Complex II.",
    },
    {
      id: "c2",
      sectionTitle: "Glycolysis",
      content: "Glucose splits into two pyruvate molecules inside the cytosol.",
    },
  ];

  const scores = computeBM25Scores("Complex I NADH electrons", docs);
  assert.ok((scores.get("c1") ?? 0) > (scores.get("c2") ?? 0));
});

test("cosineSimilarity handles orthogonal, identical, and mismatched vectors", () => {
  assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
  assert.equal(cosineSimilarity([], [1, 2]), 0);
});

test("tokenizeText removes stop words and normalizes punctuation", () => {
  const tokens = tokenizeText("What is the Role of NADH in Complex-IV?");
  assert.ok(tokens.includes("role"));
  assert.ok(tokens.includes("nadh"));
  assert.ok(!tokens.includes("the"));
  assert.ok(!tokens.includes("is"));
});

test("computeRagConfidence classifies high, medium, and low grounding", () => {
  const high = computeRagConfidence(
    [
      { similarity: 0.85, bm25Score: 1.8 },
      { similarity: 0.72, bm25Score: 0.6 },
    ],
    true
  );
  assert.equal(high.level, "high");
  assert.ok(high.score >= 62);

  const low = computeRagConfidence([{ similarity: 0.15, bm25Score: 0 }], false);
  assert.equal(low.level, "low");

  const empty = computeRagConfidence([], false);
  assert.equal(empty.level, "low");
  assert.equal(empty.score, 0);
});

test("computeNextSrsSchedule advances 1 -> 3 -> 7 -> 14 days on remembered and resets to 1 on forgotten", () => {
  const fixedNow = new Date("2026-12-02T00:00:00.000Z");

  const s1 = computeNextSrsSchedule({ outcome: "remembered", now: fixedNow });
  assert.equal(s1.srsIntervalDays, 1);
  assert.equal(s1.srsState, "remembered");
  assert.equal(s1.rememberedCount, 1);

  const s2 = computeNextSrsSchedule({
    currentIntervalDays: 1,
    outcome: "remembered",
    rememberedCount: 1,
    now: fixedNow,
  });
  assert.equal(s2.srsIntervalDays, 3);

  const s3 = computeNextSrsSchedule({
    currentIntervalDays: 3,
    outcome: "remembered",
    now: fixedNow,
  });
  assert.equal(s3.srsIntervalDays, 7);

  const s4 = computeNextSrsSchedule({
    currentIntervalDays: 7,
    outcome: "remembered",
    now: fixedNow,
  });
  assert.equal(s4.srsIntervalDays, 14);

  const sMax = computeNextSrsSchedule({
    currentIntervalDays: 14,
    outcome: "remembered",
    now: fixedNow,
  });
  assert.equal(sMax.srsIntervalDays, 14);

  const forgotten = computeNextSrsSchedule({
    currentIntervalDays: 7,
    outcome: "forgotten",
    forgottenCount: 0,
    now: fixedNow,
  });
  assert.equal(forgotten.srsIntervalDays, 1);
  assert.equal(forgotten.srsState, "forgotten");
  assert.equal(forgotten.forgottenCount, 1);
});
