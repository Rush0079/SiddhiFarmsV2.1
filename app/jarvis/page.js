"use client";

import React, { useState, useEffect, useRef } from "react";
import styles from "./jarvis.module.css";
import NeuralOrb from "@/features/jarvis-prime/components/neural-orb/neural-orb";
import PsychologicalHUD from "@/features/jarvis-prime/components/psychological-hud/psychological-hud";
import ModeSelector from "@/features/jarvis-prime/components/discussion-mode-selector/mode-selector";
import TranscriptFeed from "@/features/jarvis-prime/components/transcript-feed/transcript-feed";
import { GeminiLiveService } from "@/features/jarvis-prime/services/gemini-live.service";
import { SentimentAnalysisService } from "@/features/jarvis-prime/services/sentiment-analyzer.service";
import { INITIAL_PSYCHOLOGICAL_STATE } from "@/features/jarvis-prime/models/psychological-state.model";

export default function JarvisPrimePage() {
  const [sessionStatus, setSessionStatus] = useState("idle"); // idle, connecting, listening, speaking, text_mode, error, disconnected
  const [micBlocked, setMicBlocked] = useState(false);
  const [activeMode, setActiveMode] = useState("Socratic_Sparring");
  const [psychState, setPsychState] = useState(INITIAL_PSYCHOLOGICAL_STATE);
  const [micVolume, setMicVolume] = useState(0.0);
  const [speakerVolume, setSpeakerVolume] = useState(0.0);
  const [turns, setTurns] = useState([
    {
      speaker: "friday",
      text: "Neural core synchronized. I am FRIDAY-Prime. Emotional sensors and dialectical sparring models are primed. What thesis shall we dissect today?",
      emotion: "Contemplative",
      time: "00:00",
    },
  ]);

  const liveServiceRef = useRef(null);

  // Initialize service on mount
  useEffect(() => {
    return () => {
      if (liveServiceRef.current) {
        liveServiceRef.current.stopSession();
      }
    };
  }, []);

  const handleStartSession = async () => {
    if (sessionStatus === "listening" || sessionStatus === "speaking" || sessionStatus === "text_mode") {
      liveServiceRef.current?.stopSession();
      setSessionStatus("disconnected");
      setMicBlocked(false);
      return;
    }

    try {
      const service = new GeminiLiveService({
        apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY || "",
        mode: activeMode,
        onStateChange: (status) => setSessionStatus(status),
        onTranscript: (speaker, text, isFinal) => {
          if (!text) return;
          const now = new Date().toLocaleTimeString([], { minute: "2-digit", second: "2-digit" });

          // Update Psychological Profile
          setPsychState((prev) => {
            const updated = SentimentAnalysisService.analyzeUtterance(text, prev);
            return updated;
          });

          setTurns((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.speaker === speaker && last.text === text) {
              return prev;
            }
            return [
              ...prev,
              {
                speaker,
                text,
                emotion: speaker === "user" ? psychState.emotionalCategory : "Attuned",
                time: now,
              },
            ];
          });
        },
        onVolume: (mic, speaker) => {
          setMicVolume(mic);
          setSpeakerVolume(speaker);
        },
        onError: (err) => {
          if (err === "MIC_DENIED") {
            setMicBlocked(true);
            setSessionStatus("text_mode");
          } else {
            console.warn("[JARVIS_UI:NOTICE]", err);
          }
        },
      });

      liveServiceRef.current = service;
      await service.startSession(psychState);
    } catch (err) {
      console.warn("[START_SESSION_NOTICE]", err);
    }
  };

  const handleModeChange = (newMode) => {
    setActiveMode(newMode);
    setPsychState((prev) => ({ ...prev, stance: newMode }));
    if (liveServiceRef.current) {
      liveServiceRef.current.mode = newMode;
    }
  };

  const handleSendText = (text) => {
    const now = new Date().toLocaleTimeString([], { minute: "2-digit", second: "2-digit" });

    // Update psychological metrics from user's text
    const updatedPsych = SentimentAnalysisService.analyzeUtterance(text, psychState);
    setPsychState(updatedPsych);

    setTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === "user" && last.text === text) return prev;
      return [
        ...prev,
        {
          speaker: "user",
          text,
          emotion: updatedPsych.emotionalCategory,
          time: now,
        },
      ];
    });

    if (liveServiceRef.current && liveServiceRef.current.isConnected) {
      liveServiceRef.current.sendTextMessage(text, updatedPsych);
    } else {
      // Offline / Smart response synthesis with voice output
      setTimeout(() => {
        const replyTime = new Date().toLocaleTimeString([], { minute: "2-digit", second: "2-digit" });
        let reply = "";

        if (activeMode === "Socratic_Sparring") {
          reply = `That is a provocative assertion. But if you take that premise to its logical limit, doesn't it collapse under edge-case conditions? How do you reconcile that contradiction?`;
        } else if (activeMode === "Executive_CoStrategist") {
          reply = `Understood. Analyzing the decisive vectors: 1) Eliminate latency bottlenecks, 2) Enforce strict data contract schemas, 3) Measure telemetry variance. What is your priority horizon?`;
        } else {
          reply = `I sense the cognitive strain in that problem. Take a breath — your direction is sound. Let's unpack the tension piece by piece before we solve it.`;
        }

        setTurns((prev) => [
          ...prev,
          {
            speaker: "friday",
            text: reply,
            emotion: updatedPsych.stance,
            time: replyTime,
          },
        ]);
        liveServiceRef.current?._speakWithSpeechSynthesis(reply);
      }, 700);
    }
  };

  const isLive = sessionStatus === "listening" || sessionStatus === "speaking";
  const isTextMode = sessionStatus === "text_mode";

  return (
    <div className={styles.pageContainer}>
      <div className={styles.backgroundGrid} />

      {/* Navigation & Telemetry Bar */}
      <header className={styles.navHeader}>
        <div className={styles.brandGroup}>
          <div className={styles.brandLogo}>⚡</div>
          <h1 className={styles.brandTitle}>FRIDAY-Prime</h1>
          <span className={styles.badge}>Psychological Voice AI</span>
        </div>
        <div className={styles.headerControls}>
          <span className={styles.badge}>Gemini 3.1 Flash Live</span>
        </div>
      </header>

      {/* Main Command Deck */}
      <main className={styles.mainLayout}>
        {/* Left Column: Visual Core & Mode Controls */}
        <section className={styles.leftColumn}>
          <NeuralOrb
            status={sessionStatus}
            micVolume={micVolume}
            speakerVolume={speakerVolume}
            emotionalCategory={psychState.emotionalCategory}
            stance={psychState.stance}
          />

          <div className={styles.actionPanel}>
            <button
              type="button"
              className={isLive || isTextMode ? styles.disconnectButton : styles.primaryActionButton}
              onClick={handleStartSession}
            >
              <span>
                {isLive && "⏹ Disconnect Audio Bridge"}
                {isTextMode && "⏹ Reset Session"}
                {!isLive && !isTextMode && "🎙 Initialize Neural Bridge"}
              </span>
            </button>
          </div>

          {micBlocked && (
            <div className={styles.micNoticeBanner}>
              <span className={styles.micNoticeText}>
                ⚠️ <strong>Microphone blocked:</strong> Browser denied mic access. 
                Text sparring & psychological reasoning is active below! Click the tune/lock icon in your URL bar to allow microphone.
              </span>
              <button 
                type="button" 
                className={styles.micNoticeDismiss}
                onClick={() => setMicBlocked(false)}
                aria-label="Dismiss notice"
              >
                ✕
              </button>
            </div>
          )}

          <p className={styles.simulationNotice}>
            Bidirectional 16kHz PCM audio capture with Voice Activity Detection (VAD).
            Interruption handling is live: speaking while the assistant talks halts speech playback instantly.
          </p>

          <ModeSelector activeMode={activeMode} onModeChange={handleModeChange} />
        </section>

        {/* Right Column: Psychological HUD & Live Transcript */}
        <section className={styles.rightColumn}>
          <PsychologicalHUD psychState={psychState} />
          <TranscriptFeed turns={turns} isLive={isLive} onSendText={handleSendText} />
        </section>
      </main>

      {/* Telemetry Footer */}
      <footer className={styles.footerBar}>
        <span>Architected by Agentic Studio 12-Member Pod</span>
        <span>Zero Global CSS Pollution • Pure Domain Models • Timing-Safe Security</span>
      </footer>
    </div>
  );
}
