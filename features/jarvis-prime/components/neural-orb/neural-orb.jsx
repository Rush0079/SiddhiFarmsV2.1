"use client";

import React, { useEffect, useRef } from "react";
import styles from "./neural-orb.module.css";

/**
 * 60fps Canvas-rendered Reactive Neural Orb
 * Dynamically shifts particle frequency, chromatic aberration,
 * and expansion based on microphone amplitude, speaker volume, and psychological mood.
 */
export default function NeuralOrb({
  status = "idle", // idle, listening, speaking, thinking, connecting
  micVolume = 0.0,
  speakerVolume = 0.0,
  emotionalCategory = "Contemplative",
  stance = "Socratic_Sparring",
}) {
  const canvasRef = useRef(null);

  // Dynamic emotional color schemes
  const getColorScheme = (category, currentStance) => {
    if (currentStance === "Empathetic_Companion" || category === "Vulnerable") {
      return {
        core: "hsla(275, 90%, 65%, ",
        outer: "hsla(290, 100%, 50%, ",
        particles: "#e0a6ff",
      };
    }
    if (category === "Frustrated" || category === "Overwhelmed") {
      return {
        core: "hsla(345, 90%, 62%, ",
        outer: "hsla(15, 95%, 55%, ",
        particles: "#ff8da1",
      };
    }
    if (category === "Triumphant" || currentStance === "Executive_CoStrategist") {
      return {
        core: "hsla(38, 95%, 58%, ",
        outer: "hsla(20, 100%, 50%, ",
        particles: "#ffd479",
      };
    }
    // Default / Socratic / Contemplative
    return {
      core: "hsla(190, 95%, 52%, ",
      outer: "hsla(215, 90%, 55%, ",
      particles: "#7ceeff",
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let animationFrameId;
    let phase = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const size = Math.min(canvas.parentElement?.clientWidth || 360, 420);
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      ctx.scale(dpr, dpr);
    };

    resize();
    window.addEventListener("resize", resize);

    // Particle field
    const PARTICLE_COUNT = 45;
    const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
      angle: (i / PARTICLE_COUNT) * Math.PI * 2,
      dist: 55 + Math.random() * 65,
      speed: 0.008 + Math.random() * 0.015,
      size: 1.5 + Math.random() * 2.5,
      alpha: 0.2 + Math.random() * 0.7,
    }));

    const render = () => {
      const width = canvas.width / (window.devicePixelRatio || 1);
      const height = canvas.height / (window.devicePixelRatio || 1);
      const centerX = width / 2;
      const centerY = height / 2;

      ctx.clearRect(0, 0, width, height);

      // Amplitude response
      const activeVolume = Math.max(micVolume * 1.2, speakerVolume * 1.5);
      const pulseMultiplier = 1 + activeVolume * 0.45;
      const colors = getColorScheme(emotionalCategory, stance);

      phase += 0.035 + activeVolume * 0.04;

      // 1. Outer Glow Aura
      const auraGradient = ctx.createRadialGradient(
        centerX, centerY, 10,
        centerX, centerY, 125 * pulseMultiplier
      );
      auraGradient.addColorStop(0, colors.core + (0.45 + activeVolume * 0.3) + ")");
      auraGradient.addColorStop(0.5, colors.outer + (0.15 + activeVolume * 0.2) + ")");
      auraGradient.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = auraGradient;
      ctx.beginPath();
      ctx.arc(centerX, centerY, 130 * pulseMultiplier, 0, Math.PI * 2);
      ctx.fill();

      // 2. Harmonic Fluid Rings
      const ringCount = 3;
      for (let r = 0; r < ringCount; r++) {
        ctx.save();
        ctx.beginPath();
        const baseRadius = (55 + r * 16) * pulseMultiplier;

        for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.1) {
          const wave =
            Math.sin(a * (4 + r) + phase + r) * (6 + activeVolume * 18) +
            Math.cos(a * 2 - phase) * (4 + activeVolume * 10);
          const rad = baseRadius + wave;
          const x = centerX + Math.cos(a) * rad;
          const y = centerY + Math.sin(a) * rad;

          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        ctx.closePath();
        ctx.strokeStyle = colors.outer + (0.35 - r * 0.08 + activeVolume * 0.3) + ")";
        ctx.lineWidth = 1.8 + activeVolume * 2.2;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Central Energy Core
      const coreGradient = ctx.createRadialGradient(
        centerX - 8, centerY - 8, 4,
        centerX, centerY, 48 * pulseMultiplier
      );
      coreGradient.addColorStop(0, "#ffffff");
      coreGradient.addColorStop(0.3, colors.core + "0.95)");
      coreGradient.addColorStop(0.8, colors.outer + "0.4)");
      coreGradient.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = coreGradient;
      ctx.beginPath();
      ctx.arc(centerX, centerY, 48 * pulseMultiplier, 0, Math.PI * 2);
      ctx.fill();

      // 4. Orbiting Neural Filaments / Synaptic Particles
      ctx.fillStyle = colors.particles;
      for (const p of particles) {
        p.angle += p.speed * (1 + activeVolume * 1.5);
        const radius = p.dist * pulseMultiplier;
        const px = centerX + Math.cos(p.angle) * radius;
        const py = centerY + Math.sin(p.angle) * radius;

        ctx.save();
        ctx.globalAlpha = p.alpha * (0.6 + activeVolume * 0.4);
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [status, micVolume, speakerVolume, emotionalCategory, stance]);

  return (
    <div className={styles.orbContainer}>
      <div className={styles.canvasWrapper}>
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
      <div className={styles.statusBadge}>
        <span className={`${styles.statusDot} ${styles[status] || ""}`} />
        <span className={styles.statusLabel}>
          {status === "listening" && "Listening to your thoughts..."}
          {status === "speaking" && "FRIDAY-Prime Speaking"}
          {status === "connecting" && "Initializing Neural Bridge..."}
          {status === "text_mode" && "Text Sparring Mode Active"}
          {status === "error" && "Reconnecting Audio Bridge"}
          {status === "idle" && "Ready for Discussion"}
        </span>
      </div>
    </div>
  );
}
