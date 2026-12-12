/**
 * Audio Stream Pure Domain Model
 * Manages PCM 16-bit little-endian audio formatting, resampling,
 * Base64 conversions, and jitter buffer calculation.
 */

export const AUDIO_CONFIG = Object.freeze({
  INPUT_SAMPLE_RATE: 16000,   // Gemini Live requires 16kHz PCM
  OUTPUT_SAMPLE_RATE: 24000,  // Gemini Live outputs 24kHz PCM
  CHANNELS: 1,                // Mono
  BIT_DEPTH: 16,              // 16-bit PCM
  MIME_TYPE: "audio/pcm;rate=16000",
});

/**
 * Converts Float32Array audio data (from Web Audio API mic input) to 16-bit signed PCM ArrayBuffer.
 * Clamps audio values to [-1.0, 1.0] to prevent clipping distortion.
 *
 * @param {Float32Array} float32Array
 * @returns {ArrayBuffer} Int16 PCM buffer
 */
export function float32ToInt16PCM(float32Array) {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  let offset = 0;

  for (let i = 0; i < float32Array.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    // 0x7FFF = 32767 for positive, 0x8000 = 32768 for negative
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true); // true = little-endian
  }

  return buffer;
}

/**
 * Converts Int16 PCM ArrayBuffer back to Float32Array for Web Audio API speaker playback.
 *
 * @param {ArrayBuffer|Uint8Array} pcmData
 * @returns {Float32Array}
 */
export function int16PCMToFloat32(pcmData) {
  const bytes = pcmData instanceof Uint8Array ? pcmData : new Uint8Array(pcmData);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32Array = new Float32Array(sampleCount);
  const dataView = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  for (let i = 0; i < sampleCount; i++) {
    const int16 = dataView.getInt16(i * 2, true); // true = little-endian
    float32Array[i] = int16 / 32768.0;
  }

  return float32Array;
}

/**
 * Converts ArrayBuffer to standard Base64 string for WebSocket transmission.
 *
 * @param {ArrayBuffer} buffer
 * @returns {string} Base64 string
 */
export function arrayBufferToBase64(buffer) {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  if (typeof window !== "undefined" && window.btoa) {
    return window.btoa(binary);
  }
  return Buffer.from(binary, "binary").toString("base64");
}

/**
 * Converts Base64 string to Uint8Array.
 *
 * @param {string} base64
 * @returns {Uint8Array}
 */
export function base64ToUint8Array(base64) {
  if (typeof window !== "undefined" && window.atob) {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(base64, "base64"));
}

/**
 * Computes root-mean-square (RMS) amplitude from PCM Float32 audio chunk.
 * Returns normalized volume level between 0.0 and 1.0 for the Neural Orb visualizer.
 *
 * @param {Float32Array} audioData
 * @returns {number} Normalized amplitude (0.0 to 1.0)
 */
export function calculateRMSVolume(audioData) {
  if (!audioData || audioData.length === 0) return 0.0;
  let sumSquares = 0.0;
  for (let i = 0; i < audioData.length; i++) {
    sumSquares += audioData[i] * audioData[i];
  }
  const rms = Math.sqrt(sumSquares / audioData.length);
  // Scale RMS logarithmically for natural visual response
  return Math.min(1.0, Number((rms * 3.5).toFixed(3)));
}
