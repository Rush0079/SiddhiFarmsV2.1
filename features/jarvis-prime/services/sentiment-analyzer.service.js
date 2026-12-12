/**
 * Sentiment & Psychological Analysis Service
 * Evaluates linguistic, cognitive, and prosodic markers from user turns
 * and computes multi-dimensional psychological state updates.
 */

import { calculateNextPsychologicalState } from "../models/psychological-state.model";

// Lexical affective word dictionaries for fast client-side sentiment analysis
const POSITIVE_MARKERS = new Set([
  "great", "excellent", "brilliant", "love", "excited", "amazing", "genius", "success",
  "breakthrough", "happy", "triumph", "yes", "fantastic", "awesome", "impressive", "perfect",
  "solved", "clarity", "progress", "proud", "optimal", "beautiful"
]);

const NEGATIVE_MARKERS = new Set([
  "stuck", "frustrated", "confused", "terrible", "hate", "awful", "tired", "stressed",
  "exhausted", "failed", "broken", "annoying", "struggling", "impossible", "overwhelmed",
  "worried", "anxious", "scared", "mess", "pain", "hard", "problem"
]);

const HESITATION_MARKERS = new Set([
  "um", "uh", "like", "er", "ah", "hmm", "well...", "maybe", "i guess", "sort of", "kind of"
]);

const COGNITIVE_INQUIRY_MARKERS = new Set([
  "why", "how", "what if", "suppose", "assume", "could", "would", "analyze", "explain",
  "reason", "theory", "implication", "fundamental", "paradox", "axiom", "critique"
]);

export class SentimentAnalysisService {
  /**
   * Analyzes a textual utterance or transcript chunk.
   * Extracts valence, arousal, cognitive strain, and returns updated psychological state.
   *
   * @param {string} text - User transcript
   * @param {object} previousState - Previous psychological state
   * @param {object} prosodySignal - Optional audio prosody { pitch, energyRate }
   * @returns {object} Updated psychological state
   */
  static analyzeUtterance(text, previousState, prosodySignal = {}) {
    if (!text || typeof text !== "string") {
      return previousState;
    }

    const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    if (words.length === 0) return previousState;

    let positiveCount = 0;
    let negativeCount = 0;
    let hesitationCount = 0;
    let inquiryCount = 0;

    for (const w of words) {
      if (POSITIVE_MARKERS.has(w)) positiveCount++;
      if (NEGATIVE_MARKERS.has(w)) negativeCount++;
      if (HESITATION_MARKERS.has(w)) hesitationCount++;
      if (COGNITIVE_INQUIRY_MARKERS.has(w)) inquiryCount++;
    }

    // Valence computation (-1.0 to 1.0)
    const sentimentTotal = positiveCount + negativeCount;
    let valenceScore = previousState.valence;
    if (sentimentTotal > 0) {
      valenceScore = (positiveCount - negativeCount) / sentimentTotal;
    }

    // Arousal computation (0.0 to 1.0)
    // Excited/urgent phrasing, exclamations, or question intensity
    const hasExclamation = text.includes("!");
    const hasQuestions = (text.match(/\?/g) || []).length;
    let arousalScore = Math.min(1.0, 0.3 + (hasExclamation ? 0.25 : 0) + (hasQuestions * 0.1) + (words.length > 25 ? 0.2 : 0));
    if (prosodySignal.energyRate) {
      arousalScore = Math.min(1.0, arousalScore * 0.6 + prosodySignal.energyRate * 0.4);
    }

    // Dominance / Assertiveness (0.0 to 1.0)
    // Low hesitation and decisive statements increase dominance
    let dominanceScore = Math.max(0.1, Math.min(0.9, 0.5 + (inquiryCount * 0.1) - (hesitationCount * 0.15)));

    const turnSignal = {
      valence: valenceScore,
      arousal: arousalScore,
      dominance: dominanceScore,
      hesitationCount,
      wordCount: words.length,
    };

    return calculateNextPsychologicalState(previousState, turnSignal);
  }
}
