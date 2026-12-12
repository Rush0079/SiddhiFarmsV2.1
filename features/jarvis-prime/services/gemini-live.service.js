/**
 * Gemini Live API Bidirectional Streaming Service
 * Handles microphone capture (16kHz PCM), speaker playback (24kHz PCM),
 * WebSocket communication with Gemini Live API, Speech-to-Text,
 * and high-fidelity speech synthesis for immediate, conversational voice responses.
 */

import {
  AUDIO_CONFIG,
  float32ToInt16PCM,
  int16PCMToFloat32,
  arrayBufferToBase64,
  base64ToUint8Array,
  calculateRMSVolume,
} from "../models/audio-stream.model";
import { buildSystemInstruction } from "../models/discussion-rules.model";

export class GeminiLiveService {
  constructor(options = {}) {
    this.apiKey = options.apiKey || "";
    this.mode = options.mode || "Socratic_Sparring";
    this.onStateChange = options.onStateChange || (() => {});
    this.onTranscript = options.onTranscript || (() => {});
    this.onVolume = options.onVolume || (() => {});
    this.onError = options.onError || (() => {});

    this.audioContext = null;
    this.micStream = null;
    this.micSource = null;
    this.scriptProcessor = null;
    this.speechRecognizer = null;
    this.websocket = null;
    this.isConnected = false;
    this.isListening = false;
    this.isPlaying = false;
    this.audioQueue = [];
    this.currentSourceNode = null;
    this.receivedAudioChunkThisTurn = false;
  }

  /**
   * Initializes browser AudioContext, microphone, speech recognition,
   * and connects to the Gemini Live API over WebSockets.
   */
  async startSession(psychState = null) {
    try {
      this.onStateChange("connecting");

      // 1. Initialize Web Audio API for 24kHz speaker playback
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioContext = new AudioCtx({ sampleRate: AUDIO_CONFIG.OUTPUT_SAMPLE_RATE });
      if (this.audioContext.state === "suspended") {
        await this.audioContext.resume();
      }

      // 2. Capture Microphone with graceful fallback
      let micGranted = false;
      try {
        if (navigator?.mediaDevices?.getUserMedia) {
          try {
            this.micStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });
          } catch (strictErr) {
            console.warn("[GEMINI_LIVE:MIC] Strict constraints failed, falling back to basic audio capture:", strictErr.message);
            this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          }
          this._setupMicrophonePipeline();
          this._setupSpeechRecognition();
          micGranted = true;
        }
      } catch (micErr) {
        if (micErr.name === "NotAllowedError" || micErr.name === "PermissionDeniedError") {
          console.warn("[GEMINI_LIVE] Microphone permission denied by user. Falling back to text sparring mode.");
          this.onError("MIC_DENIED");
        } else {
          console.warn("[GEMINI_LIVE:MIC_WARN]", micErr.message);
          this.onError(micErr.message || "Microphone initialization notice.");
        }
      }

      // 3. Establish Live WebSocket Connection
      await this._connectWebSocket(psychState);

      this.isConnected = true;
      this.isListening = micGranted;
      this.onStateChange(micGranted ? "listening" : "text_mode");
    } catch (err) {
      console.warn("[GEMINI_LIVE:START_WARN]", err?.message || err);
      this.onError(err?.message || "Failed to initialize live audio session.");
      this.onStateChange("error");
    }
  }

  _setupMicrophonePipeline() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let inputContext;
    try {
      inputContext = new AudioCtx({ sampleRate: AUDIO_CONFIG.INPUT_SAMPLE_RATE });
    } catch (e) {
      inputContext = new AudioCtx();
    }
    this.micSource = inputContext.createMediaStreamSource(this.micStream);

    // Buffer size 2048 (~128ms slices at 16kHz)
    this.scriptProcessor = inputContext.createScriptProcessor(2048, 1, 1);

    this.scriptProcessor.onaudioprocess = (event) => {
      if (!this.isListening) return;

      const inputBuffer = event.inputBuffer.getChannelData(0);
      const volume = calculateRMSVolume(inputBuffer);
      this.onVolume(volume, this.isPlaying ? 0.7 : 0.0);

      // Convert to 16-bit little-endian PCM
      const pcmBuffer = float32ToInt16PCM(inputBuffer);
      const base64Audio = arrayBufferToBase64(pcmBuffer);

      // Stream to WebSocket
      this._sendRealtimeAudio(base64Audio);
    };

    this.micSource.connect(this.scriptProcessor);
    this.scriptProcessor.connect(inputContext.destination);
  }

  _setupSpeechRecognition() {
    if (typeof window === "undefined") return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript.trim();
          if (event.results[i].isFinal && transcript) {
            console.log("[GEMINI_LIVE:STT_FINAL]", transcript);
            this.onTranscript("user", transcript, true);
            this.sendTextMessage(transcript);
          }
        }
      };

      recognition.onerror = (e) => {
        // Ignorable background recognition hiccups
        if (e.error !== "no-speech") {
          console.warn("[GEMINI_LIVE:STT_WARN]", e.error);
        }
      };

      recognition.onend = () => {
        if (this.isListening) {
          try {
            recognition.start();
          } catch (e) {}
        }
      };

      recognition.start();
      this.speechRecognizer = recognition;
    } catch (e) {
      console.warn("[GEMINI_LIVE:STT_INIT_WARN]", e);
    }
  }

  async _connectWebSocket(psychState) {
    const systemInstruction = buildSystemInstruction(this.mode, psychState);

    // If no direct API key is set in browser, fallback to smart speech synthesis
    if (!this.apiKey) {
      console.log("[GEMINI_LIVE] Running in Smart Voice Mode with speech synthesis.");
      this._startSimulatedSession();
      return;
    }

    const host = "generativelanguage.googleapis.com";
    const path = `/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${this.apiKey}`;
    const wsUrl = `wss://${host}${path}`;

    this.websocket = new WebSocket(wsUrl);

    this.websocket.onopen = () => {
      console.log("[GEMINI_LIVE:WS_CONNECTED]");
      // Send initial setup payload
      const setupMsg = {
        setup: {
          model: "models/gemini-3.1-flash-live-preview",
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: "Aoede", // Warm, articulate, elegant voice
                },
              },
            },
          },
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
        },
      };
      this.websocket.send(JSON.stringify(setupMsg));
    };

    this.websocket.onmessage = async (event) => {
      try {
        let rawText;
        if (event.data instanceof Blob) {
          rawText = await event.data.text();
        } else if (typeof event.data === "string") {
          rawText = event.data;
        } else if (event.data instanceof ArrayBuffer) {
          rawText = new TextDecoder().decode(event.data);
        }
        if (!rawText) return;

        const msg = JSON.parse(rawText);
        this._handleServerMessage(msg);
      } catch (err) {
        console.warn("[GEMINI_LIVE:MSG_PARSE_WARN]", err);
      }
    };

    this.websocket.onerror = (err) => {
      console.warn("[GEMINI_LIVE:WS_WARN]", err);
      this.onError("Live audio WebSocket disconnected. Reverting to smart assistant mode.");
    };

    this.websocket.onclose = (event) => {
      console.log(`[GEMINI_LIVE:WS_CLOSED] code=${event.code} reason=${event.reason}`);
      this.isConnected = false;
      this.onStateChange("disconnected");
    };
  }

  _sendRealtimeAudio(base64Data) {
    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      const audioMessage = {
        realtimeInput: {
          audio: {
            mimeType: AUDIO_CONFIG.MIME_TYPE,
            data: base64Data,
          },
        },
      };
      this.websocket.send(JSON.stringify(audioMessage));
    }
  }

  _handleServerMessage(msg) {
    // Setup complete notification: prompt initial voice greeting
    if (msg.setupComplete) {
      console.log("[GEMINI_LIVE:SETUP_COMPLETE] Ready for voice stream.");
      this.sendTextMessage("Introduce yourself in one sharp, thought-provoking sentence.");
      return;
    }

    // 1. Interruption Signal (VAD): If user speaks while model is outputting, cancel playback immediately
    if (msg.serverContent?.interrupted) {
      console.log("[GEMINI_LIVE:INTERRUPT] User spoke - halting playback.");
      this._flushAudioQueue();
      this.onStateChange("listening");
      return;
    }

    // 2. Model Turn Audio & Text
    const parts = msg.serverContent?.modelTurn?.parts;
    if (parts && Array.isArray(parts)) {
      for (const part of parts) {
        if (part.inlineData && part.inlineData.mimeType?.startsWith("audio/")) {
          this.receivedAudioChunkThisTurn = true;
          const rawPcm = base64ToUint8Array(part.inlineData.data);
          this._queueAudioChunk(rawPcm);
        }
        if (part.text) {
          this.lastTurnText = (this.lastTurnText || "") + " " + part.text;
          this.onTranscript("friday", part.text, false);
        }
      }
    }

    if (msg.serverContent?.turnComplete) {
      if (!this.receivedAudioChunkThisTurn && this.lastTurnText) {
        this._speakWithSpeechSynthesis(this.lastTurnText.trim());
      }
      this.lastTurnText = "";
      this.receivedAudioChunkThisTurn = false;
      this.onStateChange("listening");
    }
  }

  async _queueAudioChunk(pcmBytes) {
    const float32Data = int16PCMToFloat32(pcmBytes);
    this.audioQueue.push(float32Data);

    if (this.audioContext && this.audioContext.state === "suspended") {
      try {
        await this.audioContext.resume();
      } catch (e) {}
    }

    if (!this.isPlaying) {
      this._playNextChunk();
    }
  }

  _playNextChunk() {
    if (!this.audioContext || this.audioQueue.length === 0) {
      this.isPlaying = false;
      this.onVolume(0.0, 0.0);
      return;
    }

    this.isPlaying = true;
    this.onStateChange("speaking");

    const chunk = this.audioQueue.shift();
    const audioBuffer = this.audioContext.createBuffer(
      1,
      chunk.length,
      AUDIO_CONFIG.OUTPUT_SAMPLE_RATE
    );
    audioBuffer.getChannelData(0).set(chunk);

    const source = this.audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.audioContext.destination);

    // Audio Visualizer Volume Metering
    const speakerVolume = calculateRMSVolume(chunk);
    this.onVolume(0.0, Math.max(0.6, speakerVolume));

    this.currentSourceNode = source;

    source.onended = () => {
      this._playNextChunk();
    };

    source.start();
  }

  _flushAudioQueue() {
    this.audioQueue = [];
    if (this.currentSourceNode) {
      try {
        this.currentSourceNode.stop();
        this.currentSourceNode.disconnect();
      } catch (e) {}
      this.currentSourceNode = null;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    this.isPlaying = false;
    this.onVolume(0.0, 0.0);
  }

  _speakWithSpeechSynthesis(text) {
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05;
      utterance.pitch = 1.0;

      // Select natural English voice if available
      const voices = window.speechSynthesis.getVoices();
      const preferred = voices.find(
        (v) =>
          v.lang.startsWith("en") &&
          (v.name.includes("Natural") ||
            v.name.includes("Google") ||
            v.name.includes("Samantha") ||
            v.name.includes("Zira"))
      );
      if (preferred) utterance.voice = preferred;

      utterance.onstart = () => {
        this.isPlaying = true;
        this.onStateChange("speaking");
        this.onVolume(0.0, 0.85);
      };

      utterance.onend = () => {
        this.isPlaying = false;
        this.onStateChange(this.isListening ? "listening" : "text_mode");
        this.onVolume(0.0, 0.0);
      };

      utterance.onerror = () => {
        this.isPlaying = false;
        this.onStateChange(this.isListening ? "listening" : "text_mode");
        this.onVolume(0.0, 0.0);
      };

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn("[SPEECH_SYNTHESIS_ERROR]", e);
    }
  }

  _startSimulatedSession() {
    this.onStateChange("listening");
    const welcome =
      "Systems synchronized. I am FRIDAY-Prime. Emotional sensors and Socratic reasoning models are online. What thesis shall we dissect today?";
    setTimeout(() => {
      this.onTranscript("friday", welcome, true);
      this._speakWithSpeechSynthesis(welcome);
    }, 800);
  }

  sendTextMessage(text, psychState) {
    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      const clientContent = {
        clientContent: {
          turns: [
            {
              role: "user",
              parts: [{ text: text }],
            },
          ],
          turnComplete: true,
        },
      };
      this.websocket.send(JSON.stringify(clientContent));
    }
  }

  stopSession() {
    this.isListening = false;
    this.isConnected = false;
    this._flushAudioQueue();

    if (this.speechRecognizer) {
      try {
        this.speechRecognizer.stop();
      } catch (e) {}
      this.speechRecognizer = null;
    }
    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect();
      this.scriptProcessor = null;
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }
    if (this.audioContext && this.audioContext.state !== "closed") {
      this.audioContext.close();
      this.audioContext = null;
    }

    this.onStateChange("disconnected");
  }
}
