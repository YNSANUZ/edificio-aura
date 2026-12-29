// Sons feitos na hora, sem arquivo e sem direito autoral de ninguém. O navegador só libera depois do primeiro toque ou tecla.
(function () {
  let c = null, sai = null, mudo = false;
  const abre = () => { if (!c) { c = new (window.AudioContext || window.webkitAudioContext)(); sai = c.createDynamicsCompressor(); const g = c.createGain(); g.gain.value = 0.5; sai.connect(g).connect(c.destination); } if (c.state === 'suspended') c.resume().catch(() => {}); };
  const pode = () => c && c.state === 'running' && !mudo;
  function nota(f, t0, dur, vol = 0.2, tipo = 'sine', f2) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0; o.type = tipo; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(sai); o.start(t); o.stop(t + dur + 0.02); }
  let chiado = null;
  function sopro(t0, dur, vol, freq) { if (!chiado) { chiado = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = chiado.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + t0; s.buffer = chiado; b.type = 'bandpass'; b.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(sai); s.start(t, Math.random() * 0.5, dur); }
  const S = {
    pru() { nota(330, 0, 0.16, 0.07, 'triangle', 400); nota(400, 0.17, 0.3, 0.09, 'triangle', 300); },
    morte() { sopro(0, 0.35, 0.5, 900); nota(520, 0, 0.3, 0.25, 'square', 90); nota(180, 0.32, 0.22, 0.2, 'sine', 70); },
    milho() { for (let i = 0; i < 26; i++) sopro(i * 0.08 + Math.random() * 0.05, 0.05, 0.25, 2500 + Math.random() * 2500); nota(660, 0, 0.12, 0.12); nota(880, 0.12, 0.2, 0.12); },
    tique() { nota(950, 0, 0.06, 0.12, 'square'); },
    rufo() { for (let i = 0; i < 58; i++) sopro(i * 0.07, 0.08, 0.08 + i * 0.005, 220); },
    pegou() { [523, 659, 784, 1047].forEach((f, i) => nota(f, i * 0.11, 0.5, 0.18, 'triangle')); sopro(0, 0.7, 0.35, 4000); },
    errou() { [392, 370, 349, 262].forEach((f, i) => nota(f, i * 0.26, i === 3 ? 0.8 : 0.25, 0.16, 'sawtooth')); },
    presente() { [784, 988, 1319].forEach((f, i) => nota(f, i * 0.08, 0.35, 0.12)); },
  };
  window.Som = { tocar(n) { if (pode()) S[n](); }, mudo() { mudo = !mudo; return mudo; }, abre };
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, abre);
})();
