import test from "node:test";
import assert from "node:assert/strict";

import {
  INITIAL_PSYCHOLOGICAL_STATE,
  deriveEmotionalCategory,
  calculateNextPsychologicalState,
  formatPsychologicalContext,
  EMOTIONAL_CATEGORIES,
} from "./psychological-state.model.js";

import {
  DISCUSSION_MODES,
  buildSystemInstruction,
} from "./discussion-rules.model.js";

import {
  float32ToInt16PCM,
  int16PCMToFloat32,
  arrayBufferToBase64,
  base64ToUint8Array,
  calculateRMSVolume,
} from "./audio-stream.model.js";

test("Psychological State Model: Initial state properties", () => {
  assert.strictEqual(INITIAL_PSYCHOLOGICAL_STATE.valence, 0.2);
  assert.strictEqual(INITIAL_PSYCHOLOGICAL_STATE.arousal, 0.4);
  assert.strictEqual(INITIAL_PSYCHOLOGICAL_STATE.emotionalCategory, "Contemplative");
  assert.strictEqual(INITIAL_PSYCHOLOGICAL_STATE.stance, "Socratic_Sparring");
});

test("Psychological State Model: Derive emotional category mapping", () => {
  // Frustrated: negative valence, high arousal
  assert.strictEqual(deriveEmotionalCategory(-0.6, 0.8, 0.5), EMOTIONAL_CATEGORIES.FRUSTRATED);

  // Vulnerable: negative valence, low arousal, low dominance
  assert.strictEqual(deriveEmotionalCategory(-0.4, 0.3, 0.2), EMOTIONAL_CATEGORIES.VULNERABLE);

  // Triumphant: positive valence, high arousal, high dominance
  assert.strictEqual(deriveEmotionalCategory(0.8, 0.8, 0.8), EMOTIONAL_CATEGORIES.TRIUMPHANT);

  // Analytical: moderate positive valence, moderate arousal, solid dominance
  assert.strictEqual(deriveEmotionalCategory(0.3, 0.4, 0.6), EMOTIONAL_CATEGORIES.ANALYTICAL);
});

test("Psychological State Model: Auto-stance shift under high stress", () => {
  const stressedSignal = {
    valence: -0.9,
    arousal: 0.9,
    dominance: 0.1,
    hesitationCount: 4,
    wordCount: 50,
  };

  const state1 = calculateNextPsychologicalState(INITIAL_PSYCHOLOGICAL_STATE, stressedSignal);
  const state2 = calculateNextPsychologicalState(state1, stressedSignal);
  const state3 = calculateNextPsychologicalState(state2, stressedSignal);

  assert.ok(state2.stressIndex > 0.5, `Stress index should be elevated: ${state2.stressIndex}`);
  assert.ok(state3.stressIndex > 0.6, `Stress index should be high by turn 3: ${state3.stressIndex}`);
  assert.strictEqual(state2.stance, "Empathetic_Companion", "High stress must trigger Empathetic Companion stance");
  assert.ok(state2.empathyLevel >= 0.7, "Empathy level must scale with stress");
});

test("Discussion Rules Model: System instruction compilation", () => {
  const prompt = buildSystemInstruction("Socratic_Sparring", INITIAL_PSYCHOLOGICAL_STATE);
  assert.ok(prompt.includes("FRIDAY-Prime"), "Prompt must establish FRIDAY-Prime identity");
  assert.ok(prompt.includes("SOCRATIC SPARRING MODE"), "Prompt must include active stance directive");
  assert.ok(prompt.includes("[PSYCHOLOGICAL_TELEMETRY]"), "Prompt must inject psychometrics telemetry");
});

test("Audio Stream Model: PCM 16-bit Float32 conversions and round-trip", () => {
  const floatInput = new Float32Array([0.0, 0.5, -0.5, 1.0, -1.0]);
  const pcmBuffer = float32ToInt16PCM(floatInput);

  assert.strictEqual(pcmBuffer.byteLength, floatInput.length * 2, "16-bit buffer must be 2 bytes per sample");

  const floatOutput = int16PCMToFloat32(pcmBuffer);
  assert.strictEqual(floatOutput.length, floatInput.length);

  // Values should match within 16-bit quantization epsilon
  for (let i = 0; i < floatInput.length; i++) {
    assert.ok(Math.abs(floatInput[i] - floatOutput[i]) < 0.001, `Index ${i} mismatch`);
  }
});

test("Audio Stream Model: Base64 binary serialization round-trip", () => {
  const testBytes = new Uint8Array([12, 45, 99, 255, 0, 18, 128]);
  const base64 = arrayBufferToBase64(testBytes.buffer);
  const recovered = base64ToUint8Array(base64);

  assert.deepStrictEqual(Array.from(recovered), Array.from(testBytes), "Base64 round trip must preserve exact bytes");
});

test("Audio Stream Model: RMS volume calculation", () => {
  const silence = new Float32Array([0, 0, 0, 0]);
  assert.strictEqual(calculateRMSVolume(silence), 0.0, "Silence should have 0 RMS");

  const loud = new Float32Array([0.8, -0.8, 0.9, -0.9]);
  const volume = calculateRMSVolume(loud);
  assert.ok(volume > 0.5, `Loud audio should produce high volume: ${volume}`);
});
