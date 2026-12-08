// Every sound in the game is synthesised with WebAudio: no audio files, nothing
// to load. A looping bed of filtered noise is the crowd; short shaped bursts
// and tones are the whistle, the kicks and the roar when a goal goes in.
// Browsers only let audio start after a gesture, so ensure() is called from
// the first key press or click and quietly does nothing before that.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.crowdGain = null;
    this.muted = false;
  }

  /** Start the context and the crowd bed. Safe to call again and again. */
  ensure() {
    if (this.ctx !== null) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(this.ctx.destination);
      this.startCrowdBed();
    } catch {
      this.ctx = null;
    }
  }

  /** The crowd: two seconds of brown-ish noise through a low-pass, looped forever. */
  startCrowdBed() {
    const ctx = this.ctx;
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    source.connect(filter).connect(this.crowdGain).connect(this.master);
    source.start();
  }

  /** Swell the crowd for a few seconds (a goal, a near miss, the final whistle). */
  swellCrowd(strength, seconds) {
    if (this.ctx === null || this.crowdGain === null) return;
    const now = this.ctx.currentTime;
    const gain = this.crowdGain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(Math.max(gain.value, 0.05), now);
    gain.linearRampToValueAtTime(0.05 + 0.30 * strength, now + 0.12);
    gain.exponentialRampToValueAtTime(0.05, now + seconds);
  }

  /** A boot meeting the ball: a low thump whose weight follows the kick's power. */
  kick(power) {
    if (this.ctx === null) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + 60 * power, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    gain.gain.setValueAtTime(0.25 + 0.45 * power, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** The ball bouncing on the turf: a soft, short knock. */
  bounce() {
    if (this.ctx === null) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.05);
    gain.gain.setValueAtTime(0.10, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** The referee's whistle: `blasts` short peeps, or one long one for full time. */
  whistle(blasts, longBlast) {
    if (this.ctx === null) return;
    const ctx = this.ctx;
    let at = ctx.currentTime;
    const peep = (start, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const wobble = ctx.createOscillator();
      const wobbleGain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      wobble.frequency.value = 28;
      wobbleGain.gain.value = 160;
      wobble.connect(wobbleGain).connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.055, start + 0.02);
      gain.gain.setValueAtTime(0.055, start + duration - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain).connect(this.master);
      osc.start(start);
      wobble.start(start);
      osc.stop(start + duration + 0.02);
      wobble.stop(start + duration + 0.02);
    };
    for (let i = 0; i < blasts; i += 1) {
      peep(at, longBlast && i === blasts - 1 ? 0.75 : 0.16);
      at += longBlast && i === blasts - 1 ? 0.8 : 0.24;
    }
  }

  /** A goal roar: a burst of bright noise over the crowd bed. */
  goalRoar() {
    if (this.ctx === null) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const seconds = 1.6;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.5;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(now);
    this.swellCrowd(1, 3.2);
  }

  /** A small click for menu keys and buttons. */
  click() {
    if (this.ctx === null) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Mute or unmute everything at once. Returns the new muted state. */
  toggleMute() {
    this.muted = !this.muted;
    if (this.master !== null && this.ctx !== null) {
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.6, this.ctx.currentTime);
    }
    return this.muted;
  }
}
