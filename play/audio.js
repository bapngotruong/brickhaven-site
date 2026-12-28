// All sounds are synthesized with Web Audio: no audio files.
const SFX = (() => {
  let ctx = null, master = null, musicGain = null, musicTimer = null, on = true;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
  }
  function tone(f0, f1, dur, type = 'sine', vol = 0.5, when = 0, dest) {
    if (!ctx) return; const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, when = 0, hp = 1200) {
    if (!ctx) return; const t = ctx.currentTime + when, n = Math.floor(ctx.sampleRate * dur);
    const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol; s.buffer = b; s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  const api = {
    init,
    pop() { tone(900, 180, 0.13, 'sine', 0.7); noise(0.05, 0.25); tone(120, 60, 0.18, 'triangle', 0.4, 0.02); },
    whoosh() { noise(0.35, 0.12, 0, 500); },
    right() { tone(660, 0, 0.12, 'triangle', 0.35); tone(990, 0, 0.22, 'triangle', 0.35, 0.1); },
    wrong() { tone(220, 160, 0.3, 'sawtooth', 0.18); tone(180, 120, 0.35, 'square', 0.08, 0.05); },
    calm() { tone(523, 0, 0.5, 'sine', 0.2); tone(784, 0, 0.6, 'sine', 0.14, 0.06); },
    tap() { tone(500, 420, 0.05, 'triangle', 0.15); },
    music(start) {
      if (!ctx) return; clearInterval(musicTimer); musicTimer = null; if (!start) return;
      // a short, light mystery loop: walking bass + plucked minor arpeggio (8 bars, 100 bpm)
      const beat = 0.6, prog = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]]; let bar = 0;
      const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
      const playBar = () => {
        const ch = prog[bar % 4];
        tone(mtof(ch[0] - 12), 0, beat * 1.8, 'triangle', 0.5, 0, musicGain);
        tone(mtof(ch[0] - 12), 0, beat * 1.8, 'triangle', 0.4, beat * 2, musicGain);
        [0, 1, 2, 1, 2, 1, 0, 2].forEach((k, i) => tone(mtof(ch[k] + 12), 0, 0.25, 'sine', 0.22, i * beat / 2, musicGain));
        bar++;
      };
      playBar(); musicTimer = setInterval(playBar, beat * 4 * 1000);
    },
    setOn(v) { on = v; if (master) master.gain.value = v ? 0.8 : 0; },
    isOn() { return on; }
  };
  return api;
})();
