/**
 * Audio engine using Web Audio API directly (lighter than Tone.js).
 * Plays musical pings on collisions with volume limiting.
 */

// C major pentatonic frequencies
const PENTATONIC_NOTES = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0,  // G4
  440.0,  // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
];

let audioCtx: AudioContext | null = null;
let compressor: DynamicsCompressorNode | null = null;
let masterGain: GainNode | null = null;
let initialized = false;

// Rate limiting
let pingCount = 0;
let lastPingReset = 0;
const MAX_PINGS_PER_FRAME = 6;
const PING_RESET_INTERVAL = 16; // ms

export async function initAudio(): Promise<boolean> {
  try {
    audioCtx = new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();

    // Resume if suspended (mobile browsers)
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }

    // Create compressor to prevent volume spikes
    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-24, audioCtx.currentTime);
    compressor.knee.setValueAtTime(30, audioCtx.currentTime);
    compressor.ratio.setValueAtTime(12, audioCtx.currentTime);
    compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
    compressor.release.setValueAtTime(0.25, audioCtx.currentTime);

    // Master gain
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.3, audioCtx.currentTime);

    masterGain.connect(compressor);
    compressor.connect(audioCtx.destination);

    initialized = true;
    return true;
  } catch {
    console.warn("Audio init failed");
    return false;
  }
}

export function playPing(ballCount: number) {
  if (!initialized || !audioCtx || !masterGain) return;

  const now = performance.now();
  if (now - lastPingReset > PING_RESET_INTERVAL) {
    pingCount = 0;
    lastPingReset = now;
  }
  if (pingCount >= MAX_PINGS_PER_FRAME) return;
  pingCount++;

  const ctx = audioCtx;
  const t = ctx.currentTime;

  // Pick a random pentatonic note
  const noteIdx = Math.floor(Math.random() * PENTATONIC_NOTES.length);
  const freq = PENTATONIC_NOTES[noteIdx];

  // Create oscillator
  const osc = ctx.createOscillator();
  osc.type = ballCount > 100 ? "square" : ballCount > 30 ? "triangle" : "sine";
  osc.frequency.setValueAtTime(freq, t);

  // Slight detuning for richness
  osc.detune.setValueAtTime(Math.random() * 20 - 10, t);

  // Envelope
  const env = ctx.createGain();
  const volume = Math.max(0.02, 0.15 / Math.sqrt(Math.max(1, ballCount / 5)));
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(volume, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

  osc.connect(env);
  env.connect(masterGain);

  osc.start(t);
  osc.stop(t + 0.2);
}

export function playEscapeChime(ballCount: number) {
  if (!initialized || !audioCtx || !masterGain) return;

  const now = performance.now();
  if (now - lastPingReset > PING_RESET_INTERVAL) {
    pingCount = 0;
    lastPingReset = now;
  }
  if (pingCount >= MAX_PINGS_PER_FRAME) return;
  pingCount++;

  const ctx = audioCtx;
  const t = ctx.currentTime;

  // Play a chord-like chime (two notes)
  for (let i = 0; i < 2; i++) {
    const noteIdx = Math.floor(Math.random() * PENTATONIC_NOTES.length);
    const freq = PENTATONIC_NOTES[noteIdx] * (i === 1 ? 1.5 : 1); // fifth harmony

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);

    const env = ctx.createGain();
    const volume = Math.max(0.03, 0.2 / Math.sqrt(Math.max(1, ballCount / 3)));
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.4);

    osc.connect(env);
    env.connect(masterGain!);

    osc.start(t + i * 0.05);
    osc.stop(t + 0.5);
  }
}

export function playExplosion() {
  if (!initialized || !audioCtx || !masterGain) return;

  const ctx = audioCtx;
  const t = ctx.currentTime;

  // White noise burst
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.3, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 2);

  // Low-pass filter for rumble
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(2000, t);
  filter.frequency.exponentialRampToValueAtTime(100, t + 2);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(masterGain);

  noise.start(t);
  noise.stop(t + 2);

  // Rising chord
  const chord = [261.63, 329.63, 392, 523.25];
  for (const freq of chord) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 4, t + 1.5);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.1, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 2);

    osc.connect(env);
    env.connect(masterGain!);

    osc.start(t);
    osc.stop(t + 2.5);
  }
}

export function setMasterVolume(vol: number) {
  if (masterGain && audioCtx) {
    masterGain.gain.setValueAtTime(vol, audioCtx.currentTime);
  }
}

export function isAudioInitialized(): boolean {
  return initialized;
}
