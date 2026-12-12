/**
 * Psychological State Pure Domain Model
 * Tracks multi-dimensional emotional state (Valence, Arousal, Dominance - VAD),
 * cognitive load, stress indices, and dynamic empathy adaptation.
 * 100% pure functions, testable without database or network mocks.
 */

/**
 * Psychological Dimensional Vectors:
 * - valence: -1.0 (deeply distressed/negative) to +1.0 (joyful/triumphant)
 * - arousal: 0.0 (calm/lethargic) to 1.0 (hyper-energized/agitated)
 * - dominance: 0.0 (submissive/vulnerable) to 1.0 (commanding/assertive)
 * - cognitiveLoad: 0.0 (relaxed/flowing) to 1.0 (overwhelmed/strained)
 */
export const INITIAL_PSYCHOLOGICAL_STATE = Object.freeze({
  valence: 0.2,            // Slightly positive default
  arousal: 0.4,            // Normal alert baseline
  dominance: 0.5,          // Balanced assertiveness
  cognitiveLoad: 0.3,      // Moderate baseline mental bandwidth
  stressIndex: 0.2,        // Low stress
  emotionalCategory: "Contemplative",
  stance: "Socratic_Sparring", // Socratic_Sparring | Executive_CoStrategist | Empathetic_Companion
  empathyLevel: 0.6,
  turnCount: 0,
});

export const EMOTIONAL_CATEGORIES = Object.freeze({
  CONTEMPLATIVE: "Contemplative",
  ANALYTICAL: "Analytical",
  VULNERABLE: "Vulnerable",
  FRUSTRATED: "Frustrated",
  TRIUMPHANT: "Triumphant",
  OVERWHELMED: "Overwhelmed",
  CURIOUS: "Curious",
});

/**
 * Derives emotional category from 3D VAD vector.
 * @param {number} v - Valence (-1.0 to 1.0)
 * @param {number} a - Arousal (0.0 to 1.0)
 * @param {number} d - Dominance (0.0 to 1.0)
 * @returns {string} EmotionalCategory
 */
export function deriveEmotionalCategory(v, a, d) {
  if (v < -0.3 && a > 0.6) return EMOTIONAL_CATEGORIES.FRUSTRATED;
  if (v < -0.2 && a <= 0.6 && d < 0.4) return EMOTIONAL_CATEGORIES.VULNERABLE;
  if (v < -0.2 && a > 0.5 && d < 0.4) return EMOTIONAL_CATEGORIES.OVERWHELMED;
  if (v > 0.4 && a > 0.6 && d > 0.6) return EMOTIONAL_CATEGORIES.TRIUMPHANT;
  if (v >= 0.1 && a < 0.6 && d >= 0.4) return EMOTIONAL_CATEGORIES.ANALYTICAL;
  if (a > 0.5 && v >= 0.0) return EMOTIONAL_CATEGORIES.CURIOUS;
  return EMOTIONAL_CATEGORIES.CONTEMPLATIVE;
}

/**
 * Calculates updated psychological trajectory incorporating new turn signals.
 * Applies exponential moving average (EMA) smoothing to prevent jarring jumps.
 *
 * @param {object} currentState - Previous state
 * @param {object} turnSignal - Detected input signal { valenceDelta, arousalDelta, cognitiveCues }
 * @returns {object} Updated state
 */
export function calculateNextPsychologicalState(currentState, turnSignal = {}) {
  const alpha = 0.35; // Smoothing factor (0 < alpha <= 1)

  const rawValence = Math.max(-1.0, Math.min(1.0, (turnSignal.valence ?? currentState.valence)));
  const rawArousal = Math.max(0.0, Math.min(1.0, (turnSignal.arousal ?? currentState.arousal)));
  const rawDominance = Math.max(0.0, Math.min(1.0, (turnSignal.dominance ?? currentState.dominance)));

  // Smoothed vectors
  const valence = Number((currentState.valence * (1 - alpha) + rawValence * alpha).toFixed(3));
  const arousal = Number((currentState.arousal * (1 - alpha) + rawArousal * alpha).toFixed(3));
  const dominance = Number((currentState.dominance * (1 - alpha) + rawDominance * alpha).toFixed(3));

  // Cognitive load calculation based on hesitation markers, sentence breaks, and arousal
  const hesitationFactor = (turnSignal.hesitationCount || 0) * 0.15;
  const sentenceComplexity = (turnSignal.wordCount && turnSignal.wordCount > 40) ? 0.2 : 0.0;
  const rawLoad = Math.max(0.0, Math.min(1.0, arousal * 0.5 + hesitationFactor + sentenceComplexity));
  const cognitiveLoad = Number((currentState.cognitiveLoad * 0.7 + rawLoad * 0.3).toFixed(3));

  // Stress index is a synthesis of high arousal, negative valence, and cognitive strain
  const negativeValenceWeight = Math.max(0, -valence) * 0.5;
  const arousalWeight = arousal * 0.3;
  const loadWeight = cognitiveLoad * 0.2;
  const stressIndex = Number(Math.min(1.0, negativeValenceWeight + arousalWeight + loadWeight).toFixed(3));

  // Determine emotional category
  const emotionalCategory = deriveEmotionalCategory(valence, arousal, dominance);

  // Dynamic Empathy Level: scales up whenever stress, frustration, or vulnerability increases
  let empathyLevel = 0.5;
  if (
    stressIndex > 0.5 ||
    emotionalCategory === EMOTIONAL_CATEGORIES.VULNERABLE ||
    emotionalCategory === EMOTIONAL_CATEGORIES.OVERWHELMED ||
    emotionalCategory === EMOTIONAL_CATEGORIES.FRUSTRATED
  ) {
    empathyLevel = Math.min(1.0, 0.6 + stressIndex * 0.4);
  } else if (emotionalCategory === EMOTIONAL_CATEGORIES.ANALYTICAL || emotionalCategory === EMOTIONAL_CATEGORIES.TRIUMPHANT) {
    empathyLevel = 0.4; // Cooler, more objective sparring stance
  }

  // Auto-Stance Recommendation if in auto mode
  let stance = currentState.stance;
  if (
    stressIndex >= 0.5 ||
    emotionalCategory === EMOTIONAL_CATEGORIES.VULNERABLE ||
    emotionalCategory === EMOTIONAL_CATEGORIES.OVERWHELMED
  ) {
    stance = "Empathetic_Companion";
  } else if (cognitiveLoad > 0.7 && valence >= 0) {
    stance = "Executive_CoStrategist";
  } else if (currentState.stance !== "Empathetic_Companion" && currentState.stance !== "Executive_CoStrategist") {
    stance = "Socratic_Sparring";
  }

  return {
    valence,
    arousal,
    dominance,
    cognitiveLoad,
    stressIndex,
    emotionalCategory,
    stance,
    empathyLevel: Number(empathyLevel.toFixed(2)),
    turnCount: (currentState.turnCount || 0) + 1,
  };
}

/**
 * Formats psychological profile for real-time prompt injection into the AI.
 * @param {object} state
 * @returns {string} Formatted context block
 */
export function formatPsychologicalContext(state) {
  return [
    `[PSYCHOLOGICAL_TELEMETRY]`,
    `Emotional State: ${state.emotionalCategory}`,
    `Valence (Pleasantness): ${state.valence > 0 ? '+' : ''}${state.valence}`,
    `Arousal (Energy/Urgency): ${state.arousal}`,
    `Cognitive Load: ${state.cognitiveLoad}`,
    `Stress Index: ${state.stressIndex}`,
    `Recommended Stance: ${state.stance}`,
    `Empathy Calibration: ${state.empathyLevel}`,
  ].join("\n");
}
