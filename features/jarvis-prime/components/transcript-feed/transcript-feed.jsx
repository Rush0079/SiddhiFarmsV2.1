"use client";

import React, { useEffect, useRef } from "react";
import styles from "./transcript-feed.module.css";

/**
 * Real-time Conversational Transcript Timeline
 * Shows streaming user & assistant dialogue with emotional markers.
 */
export default function TranscriptFeed({ turns = [], isLive = false, onSendText = () => {} }) {
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const val = inputRef.current?.value.trim();
      if (val) {
        onSendText(val);
        inputRef.current.value = "";
      }
    }
  };

  return (
    <div className={styles.feedContainer}>
      <div className={styles.feedHeader}>
        <div className={styles.headerLeft}>
          <span className={styles.timelineIcon}>💬</span>
          <span className={styles.headerTitle}>Live Neural Transcript</span>
        </div>
        <span className={styles.turnCount}>{turns.length} utterances</span>
      </div>

      <div ref={scrollRef} className={styles.turnsList}>
        {turns.length === 0 ? (
          <div className={styles.emptyState}>
            <p>Awaiting first vocal input...</p>
            <span className={styles.emptyHint}>
              Click &quot;Initialize Neural Bridge&quot; and begin speaking, or type below.
            </span>
          </div>
        ) : (
          turns.map((turn, idx) => {
            const isUser = turn.speaker === "user";
            return (
              <div
                key={idx}
                className={`${styles.turnCard} ${isUser ? styles.userCard : styles.fridayCard}`}
              >
                <div className={styles.turnMeta}>
                  <span className={styles.speakerBadge}>
                    {isUser ? "You" : "FRIDAY-Prime"}
                  </span>
                  {turn.emotion && (
                    <span className={styles.emotionTag}>{turn.emotion}</span>
                  )}
                  <span className={styles.turnTime}>{turn.time || "now"}</span>
                </div>
                <p className={styles.turnText}>{turn.text}</p>
              </div>
            );
          })
        )}
      </div>

      <div className={styles.inputBar}>
        <input
          ref={inputRef}
          type="text"
          placeholder="Type an argument or question (or speak into mic)..."
          className={styles.textInput}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className={styles.sendButton}
          onClick={() => {
            const val = inputRef.current?.value.trim();
            if (val) {
              onSendText(val);
              inputRef.current.value = "";
            }
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
