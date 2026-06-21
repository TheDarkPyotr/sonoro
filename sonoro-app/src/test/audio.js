// A fake HTMLAudioElement for player tests, plus an installer that makes `new Audio()`
// return fakes the test can drive (dispatch loadedmetadata/timeupdate/ended/error).

export class FakeAudio {
  constructor() {
    this.listeners = {};
    this.paused = true;
    this.currentTime = 0;
    this.duration = NaN;
    this.volume = 1;
    this._src = '';
  }

  get src() { return this._src; }
  set src(v) { this._src = v; }

  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
  }

  /** Dispatch an event to listeners (test-only helper). */
  emit(type) { (this.listeners[type] || []).forEach((f) => f()); }

  play() { this.paused = false; this.emit('play'); return Promise.resolve(); }
  pause() { this.paused = true; this.emit('pause'); }
}

/**
 * Replace global `Audio` so the player engine's `new Audio()` returns trackable fakes.
 * Returns a handle exposing `last` (the most recently created fake) and `instances`.
 */
export function installFakeAudio() {
  const instances = [];
  globalThis.Audio = function FakeAudioCtor() {
    const a = new FakeAudio();
    instances.push(a);
    return a;
  };
  return {
    instances,
    get last() { return instances[instances.length - 1]; },
  };
}

// --- Web Audio stub (feature 005 visualizer) ---------------------------------
// jsdom has no Web Audio; the provider creates an AudioContext + AnalyserNode for the
// visualizer. Install fakes so that graph construction is a no-op in tests.

class FakeAnalyser {
  constructor() { this.fftSize = 2048; this.frequencyBinCount = 1024; }
  getByteFrequencyData(arr) { arr.fill(0); }
  connect() {}
  disconnect() {}
}

class FakeAudioContext {
  constructor() { this.state = 'running'; this.destination = {}; }
  createMediaElementSource() { return { connect() {}, disconnect() {} }; }
  createAnalyser() { return new FakeAnalyser(); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

/** Make `AudioContext` available in jsdom so the provider's Web Audio graph is inert. */
export function installFakeWebAudio() {
  globalThis.AudioContext = FakeAudioContext;
  globalThis.webkitAudioContext = FakeAudioContext;
  return { FakeAudioContext, FakeAnalyser };
}
