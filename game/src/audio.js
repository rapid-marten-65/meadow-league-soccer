// Tiny synthesized sound kit: whistle, kick thump and a crowd that swells on goals.
// No audio files - every sound is built from oscillators and filtered noise.

export function createAudio() {
  let ctx = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, seconds, type, gainPeak, when = 0) {
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const t0 = ac.currentTime + when;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainPeak, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + seconds);
  }

  function noise(seconds, gainPeak, filterFreq) {
    const ac = ensure();
    if (!ac) return;
    const frames = Math.floor(ac.sampleRate * seconds);
    const buffer = ac.createBuffer(1, frames, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ac.createGain();
    gain.gain.value = gainPeak;
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  }

  return {
    unlock() { ensure(); },
    kick(power) { noise(0.09, 0.12 + power * 0.2, 300); },
    whistle(times = 1) {
      for (let i = 0; i < times; i++) tone(2350, 0.28, 'square', 0.05, i * 0.36);
    },
    crowdCheer() {
      noise(1.6, 0.30, 900);
      noise(1.1, 0.18, 1400);
      tone(392, 0.5, 'triangle', 0.05, 0.05);
      tone(523, 0.6, 'triangle', 0.05, 0.18);
    },
    crowdGroan() {
      noise(0.9, 0.16, 500);
      tone(196, 0.7, 'triangle', 0.06, 0.05);
    },
  };
}
