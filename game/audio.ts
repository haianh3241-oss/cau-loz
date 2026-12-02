let ctx: AudioContext | undefined;
let whiteNoiseBuf: AudioBuffer | undefined;

function ensureNoiseBuffer(c: AudioContext): AudioBuffer {
  if (whiteNoiseBuf && whiteNoiseBuf.sampleRate === c.sampleRate) {
    return whiteNoiseBuf;
  }
  const len = Math.ceil(c.sampleRate * 0.25);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  whiteNoiseBuf = buf;
  return buf;
}

export function unlockAudio() {
  try {
    const Audio =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    if (!ctx) {
      ctx = new Audio({ latencyHint: "interactive" });
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    ensureNoiseBuffer(ctx);
  } catch {}
}

function tone(
  hz: number,
  end: number,
  duration: number,
  volume: number,
  type: OscillatorType = "triangle",
  offset = 0,
) {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime + offset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, end), t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration + 0.015);
}

function noiseBurst(len: number, freq: number, q: number, volume: number, offset = 0) {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime + offset;
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = ensureNoiseBuffer(ctx);
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = q;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t);
  src.stop(t + len + 0.01);
}

export function sound(kind: string) {
  if (!ctx || ctx.state !== "running") return;

  if (kind === "point") {
    tone(540, 540, 0.12, 0.09, "sine", 0);
    tone(810, 810, 0.16, 0.06, "sine", 0.09);
    return;
  }
  if (kind === "rageReady") {
    tone(587, 880, 0.14, 0.08, "sine", 0);
    tone(880, 1175, 0.18, 0.07, "triangle", 0.08);
    return;
  }
  if (kind === "pickup") {
    tone(480, 620, 0.08, 0.09, "sine", 0);
    tone(660, 880, 0.11, 0.08, "sine", 0.06);
    return;
  }
  if (kind === "whiff") {
    noiseBurst(0.09, 1700, 0.65, 0.26);
    tone(360, 150, 0.08, 0.06, "sine", 0);
    return;
  }
  if (kind === "stumble") {
    noiseBurst(0.14, 480, 0.7, 0.52);
    tone(190, 62, 0.16, 0.22, "triangle", 0);
    tone(820, 520, 0.07, 0.06, "triangle", 0.26);
    return;
  }
  if (kind === "crowdLaugh") {
    const bursts = [
      [0.08, 390, 320],
      [0.2, 440, 360],
      [0.32, 370, 290],
      [0.44, 420, 310],
      [0.57, 350, 260],
    ];
    for (const [off, f1, f2] of bursts) {
      noiseBurst(0.11, 1350, 2.2, 0.2, off);
      tone(f1, f2, 0.1, 0.08, "triangle", off);
      tone(f1 * 1.26, f2 * 1.2, 0.1, 0.06, "sine", off + 0.02);
    }
    return;
  }
  if (kind === "dash") {
    noiseBurst(0.11, 1400, 0.65, 0.24);
    tone(320, 150, 0.09, 0.07, "sine", 0);
    return;
  }
  if (kind === "block") {
    noiseBurst(0.08, 3600, 1.3, 0.45);
    tone(1450, 520, 0.09, 0.14, "triangle", 0);
    tone(980, 1320, 0.08, 0.07, "sine", 0.03);
    return;
  }
  if (kind === "backhand") {
    noiseBurst(0.095, 3200, 1.0, 0.42);
    tone(1280, 440, 0.09, 0.14, "triangle", 0);
    tone(760, 960, 0.07, 0.05, "sine", 0.02);
    return;
  }
  if (kind === "drive") {
    noiseBurst(0.075, 2900, 1.05, 0.44);
    tone(1180, 380, 0.08, 0.15, "triangle", 0);
    return;
  }
  if (kind === "jump_smash") {
    noiseBurst(0.18, 2100, 0.75, 0.75);
    tone(680, 82, 0.19, 0.3, "sawtooth", 0);
    tone(250, 62, 0.22, 0.24, "sine", 0.01);
    return;
  }
  if (kind === "smash") {
    noiseBurst(0.13, 2400, 0.85, 0.56);
    tone(880, 150, 0.13, 0.2, "triangle", 0);
    return;
  }
  if (kind === "drop") {
    noiseBurst(0.052, 4400, 0.9, 0.2);
    tone(1590, 840, 0.052, 0.07, "triangle", 0);
    return;
  }

  // clear / serve default
  noiseBurst(0.085, 3000, 0.85, 0.37);
  tone(1110, 330, 0.085, 0.13, "triangle", 0);
}
