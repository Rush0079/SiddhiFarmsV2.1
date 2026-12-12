"use client";

import React from "react";
import styles from "./mode-selector.module.css";
import { DISCUSSION_MODES } from "../../models/discussion-rules.model";

/**
 * Discussion Mode Selector
 * Allows switching between Socratic Sparring, Executive Strategy, and Empathetic Companion.
 */
export default function ModeSelector({ activeMode = "Socratic_Sparring", onModeChange = () => {} }) {
  const modes = [
    {
      id: "Socratic_Sparring",
      name: "Socratic Sparring",
      tagline: "Intellectual debate partner. Challenges assumptions & tests edge-cases.",
      icon: "🧠",
    },
    {
      id: "Executive_CoStrategist",
      name: "Executive Co-Strategist",
      tagline: "High-bandwidth tactical architect. Decomposes problems into decisive vectors.",
      icon: "⚡",
    },
    {
      id: "Empathetic_Companion",
      name: "Empathetic Companion",
      tagline: "Psychologically grounded confidant. Active listening, validation & clarity.",
      icon: "🕊️",
    },
  ];

  return (
    <div className={styles.selectorContainer}>
      <div className={styles.selectorHeader}>
        <span className={styles.label}>Cognitive Stance</span>
        <span className={styles.activeTag}>
          {DISCUSSION_MODES[activeMode?.toUpperCase()]?.name || "Active"}
        </span>
      </div>

      <div className={styles.buttonGrid}>
        {modes.map((m) => {
          const isSelected = activeMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              className={`${styles.modeButton} ${isSelected ? styles.selected : ""}`}
              onClick={() => onModeChange(m.id)}
            >
              <div className={styles.buttonTop}>
                <span className={styles.icon}>{m.icon}</span>
                <span className={styles.modeName}>{m.name}</span>
              </div>
              <p className={styles.modeTagline}>{m.tagline}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
