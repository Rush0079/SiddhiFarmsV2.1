"use client";

import React from "react";
import styles from "./psychological-hud.module.css";

/**
 * Psychological & Sentimental Analysis HUD
 * Real-time telemetry displaying emotional vectors, stress index,
 * cognitive load, and dynamic empathy levels.
 */
export default function PsychologicalHUD({ psychState = {} }) {
  const {
    valence = 0.2,
    arousal = 0.4,
    cognitiveLoad = 0.3,
    stressIndex = 0.2,
    empathyLevel = 0.6,
    emotionalCategory = "Contemplative",
    stance = "Socratic_Sparring",
    turnCount = 0,
  } = psychState;

  // Normalized percentages for bar rendering
  const valencePercent = Math.round(((valence + 1.0) / 2.0) * 100);
  const arousalPercent = Math.round(arousal * 100);
  const loadPercent = Math.round(cognitiveLoad * 100);
  const stressPercent = Math.round(stressIndex * 100);
  const empathyPercent = Math.round(empathyLevel * 100);

  const getCategoryClass = (cat) => {
    switch (cat) {
      case "Vulnerable":
      case "Overwhelmed":
        return styles.catVulnerable;
      case "Frustrated":
        return styles.catFrustrated;
      case "Triumphant":
        return styles.catTriumphant;
      case "Analytical":
        return styles.catAnalytical;
      default:
        return styles.catContemplative;
    }
  };

  return (
    <div className={styles.hudContainer}>
      <div className={styles.hudHeader}>
        <div className={styles.titleGroup}>
          <span className={styles.hudPulseDot} />
          <h3 className={styles.hudTitle}>Psychological & Sentimental Telemetry</h3>
        </div>
        <span className={styles.turnBadge}>Turn #{turnCount}</span>
      </div>

      <div className={styles.stateBanner}>
        <div className={styles.stateLabel}>Dominant Emotional State</div>
        <div className={`${styles.categoryBadge} ${getCategoryClass(emotionalCategory)}`}>
          {emotionalCategory}
        </div>
      </div>

      <div className={styles.metricGrid}>
        {/* Valence: Pleasantness spectrum */}
        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span className={styles.metricName}>Valence (Emotional Polarity)</span>
            <span className={styles.metricValue}>
              {valence > 0 ? `+${valence.toFixed(2)}` : valence.toFixed(2)}
            </span>
          </div>
          <div className={styles.meterTrack}>
            <div
              className={`${styles.meterFill} ${styles.valenceFill}`}
              style={{ width: `${valencePercent}%` }}
            />
          </div>
          <div className={styles.meterLabels}>
            <span>Distressed</span>
            <span>Neutral</span>
            <span>Empowered</span>
          </div>
        </div>

        {/* Arousal: Energy / Urgency */}
        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span className={styles.metricName}>Arousal (Urgency & Energy)</span>
            <span className={styles.metricValue}>{(arousal * 100).toFixed(0)}%</span>
          </div>
          <div className={styles.meterTrack}>
            <div
              className={`${styles.meterFill} ${styles.arousalFill}`}
              style={{ width: `${arousalPercent}%` }}
            />
          </div>
          <div className={styles.meterLabels}>
            <span>Calm</span>
            <span>Alert</span>
            <span>Hyper-Driven</span>
          </div>
        </div>

        {/* Cognitive Load */}
        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span className={styles.metricName}>Cognitive Load</span>
            <span className={styles.metricValue}>{(cognitiveLoad * 100).toFixed(0)}%</span>
          </div>
          <div className={styles.meterTrack}>
            <div
              className={`${styles.meterFill} ${styles.loadFill}`}
              style={{ width: `${loadPercent}%` }}
            />
          </div>
          <div className={styles.meterLabels}>
            <span>Flow State</span>
            <span>Moderate</span>
            <span>Strained</span>
          </div>
        </div>

        {/* Stress & Dynamic Empathy */}
        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span className={styles.metricName}>Dynamic Empathy Calibration</span>
            <span className={styles.metricValue}>{(empathyLevel * 100).toFixed(0)}%</span>
          </div>
          <div className={styles.meterTrack}>
            <div
              className={`${styles.meterFill} ${styles.empathyFill}`}
              style={{ width: `${empathyPercent}%` }}
            />
          </div>
          <div className={styles.meterLabels}>
            <span>Objective Sparring</span>
            <span>Attuned</span>
            <span>Deep Grounding</span>
          </div>
        </div>
      </div>

      <div className={styles.adaptiveInsight}>
        <span className={styles.insightIcon}>⚡</span>
        <span className={styles.insightText}>
          {stressIndex > 0.6
            ? "High cognitive tension detected. Modulating voice to warm, grounding pacing with validation before synthesis."
            : arousal > 0.6
            ? "High mental acuity and confidence detected. Engaging Socratic counter-theses and dialectical edge-case sparring."
            : "Conversational rhythm in optimal equilibrium. Ready for first-principles dissection."}
        </span>
      </div>
    </div>
  );
}
