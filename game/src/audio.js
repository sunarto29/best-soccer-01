// Every sound is synthesised with WebAudio: the referee's whistle, boot on ball,
// the clang of a post, and a crowd that swells when the ball crosses the line.
// No audio files, nothing to download, and it stays silent until the first
// key press or click gives the browser permission to make noise.

export function createAudio() {
  let context = null;
  let master = null;
  let crowdGain = null;
  let muted = false;

  function ensureContext() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(context.destination);
    startCrowdBed();
    return true;
  }

  // A looped wash of filtered noise: the terrace hum under everything, its
  // volume following how excited the match says the crowd is.
  function startCrowdBed() {
    const seconds = 3;
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.94 + white * 0.06;
      data[i] = last * 2.6;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 720;
    filter.Q.value = 0.55;
    crowdGain = context.createGain();
    crowdGain.gain.value = 0.035;
    source.connect(filter).connect(crowdGain).connect(master);
    source.start();
  }

  function tone({ freq, endFreq, type = 'sine', seconds, gain, delay = 0 }) {
    if (!context) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + seconds);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  function noiseBurst({ seconds, gain, freq, q = 1, delay = 0 }) {
    if (!context) return;
    const start = context.currentTime + delay;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = context.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter).connect(amp).connect(master);
    source.start(start);
  }

  function whistleBlast(delay, seconds) {
    // A pea whistle: a shrill tone wobbling fast around 2.3 kHz.
    if (!context) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const wobble = context.createOscillator();
    const wobbleGain = context.createGain();
    const amp = context.createGain();
    osc.type = 'square';
    osc.frequency.value = 2280;
    wobble.frequency.value = 42;
    wobbleGain.gain.value = 260;
    wobble.connect(wobbleGain).connect(osc.frequency);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
    amp.gain.setValueAtTime(0.11, start + seconds - 0.03);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    const soften = context.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 3600;
    osc.connect(soften).connect(amp).connect(master);
    osc.start(start);
    wobble.start(start);
    osc.stop(start + seconds + 0.02);
    wobble.stop(start + seconds + 0.02);
  }

  return {
    unlock() {
      ensureContext();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.8;
      return muted;
    },
    // The terrace hum rises with the match's excitement meter.
    setCrowdExcitement(level) {
      if (!context || !crowdGain) return;
      const target = 0.028 + level * 0.075;
      crowdGain.gain.setTargetAtTime(target, context.currentTime, 0.35);
    },
    play(event) {
      if (!context || muted) return;
      switch (event) {
        case 'whistle':
          whistleBlast(0, 0.34);
          break;
        case 'whistle2':
          whistleBlast(0, 0.3);
          whistleBlast(0.42, 0.55);
          break;
        case 'whistle3':
          whistleBlast(0, 0.28);
          whistleBlast(0.4, 0.28);
          whistleBlast(0.8, 0.85);
          break;
        case 'kick':
          tone({ freq: 150, endFreq: 52, seconds: 0.16, gain: 0.5 });
          noiseBurst({ seconds: 0.07, gain: 0.16, freq: 900 });
          break;
        case 'softKick':
          tone({ freq: 120, endFreq: 60, seconds: 0.1, gain: 0.26 });
          break;
        case 'bounce':
          tone({ freq: 96, endFreq: 55, seconds: 0.09, gain: 0.14 });
          break;
        case 'tackle':
          noiseBurst({ seconds: 0.14, gain: 0.2, freq: 420, q: 0.7 });
          break;
        case 'post':
          tone({ freq: 1244, seconds: 0.7, gain: 0.16, type: 'triangle' });
          tone({ freq: 1868, seconds: 0.45, gain: 0.07, type: 'triangle' });
          break;
        case 'cheer':
          noiseBurst({ seconds: 1.9, gain: 0.5, freq: 980, q: 0.45 });
          noiseBurst({ seconds: 1.2, gain: 0.3, freq: 1500, q: 0.5, delay: 0.12 });
          break;
        case 'groan':
          noiseBurst({ seconds: 1.1, gain: 0.34, freq: 520, q: 0.6 });
          tone({ freq: 220, endFreq: 165, seconds: 0.7, gain: 0.05, type: 'sawtooth' });
          break;
        case 'click':
          tone({ freq: 660, endFreq: 520, seconds: 0.06, gain: 0.12, type: 'triangle' });
          break;
        default:
          break;
      }
    },
  };
}
