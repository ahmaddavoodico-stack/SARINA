import { useCallback, useEffect, useRef, useState } from 'react';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function makeNoiseBuffer(context) {
  const length = context.sampleRate * 2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let previous = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    previous = previous * 0.72 + white * 0.28;
    data[i] = previous * 0.72 + white * 0.28;
  }
  return buffer;
}

function makeNoiseChannel(context, buffer, master, type, frequency, q = 0.7) {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  gain.gain.value = 0;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start();
  return { source, filter, gain };
}

/** Weather-aware ambient sound. Playback starts only after the farmer taps the control. */
export default function FarmAmbientAudio({ hasWater = false }) {
  const [enabled, setEnabled] = useState(false);
  const graph = useRef(null);
  const chirpTimer = useRef(null);
  const windTimer = useRef(null);
  const enabledRef = useRef(false);
  const volumeRef = useRef(45);
  const weatherRef = useRef(null);

  const updateLevels = useCallback(() => {
    const audio = graph.current;
    if (!audio) return;
    const current = weatherRef.current;
    const now = audio.context.currentTime;
    const rainMm = Number(current?.precipitation) || Number(current?.rain) || 0;
    const code = Number(current?.code);
    const raining = rainMm > 0.1 || (code >= 51 && code <= 82);
    const wind = Math.max(Number(current?.windSpeed) || 0, (Number(current?.windGusts) || 0) * 0.72);
    const rainLevel = raining ? clamp(0.12 + rainMm * 0.04, 0.12, 0.38) : 0;
    const windLevel = wind > 3 ? clamp(0.08 + (wind - 3) * 0.022, 0, 0.3) : 0;
    const waterLevel = hasWater && current?.isDay && !raining && wind < 10 ? 0.1 : 0;
    const masterLevel = enabledRef.current ? volumeRef.current / 100 : 0;
    audio.master.gain.setTargetAtTime(masterLevel, now, 0.35);
    audio.rain.gain.gain.setTargetAtTime(rainLevel, now, 0.8);
    // Wind is rendered as occasional soft gusts rather than a constant drone.
    if (windLevel <= 0.001) audio.wind.gain.gain.setTargetAtTime(0, now, 0.8);
    audio.water.gain.gain.setTargetAtTime(waterLevel, now, 1.2);
  }, [hasWater]);

  const buildGraph = useCallback(() => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    const context = new AudioContextClass();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    const buffer = makeNoiseBuffer(context);
    return {
      context,
      master,
      rain: makeNoiseChannel(context, buffer, master, 'bandpass', 1800, 0.45),
      wind: makeNoiseChannel(context, buffer, master, 'lowpass', 360, 0.6),
      water: makeNoiseChannel(context, buffer, master, 'bandpass', 850, 0.35),
    };
  }, []);

  const scheduleWindPulse = useCallback(() => {
    if (windTimer.current) window.clearTimeout(windTimer.current);
    const pulse = () => {
      const audio = graph.current;
      const current = weatherRef.current;
      if (!audio || !enabledRef.current || audio.context.state !== 'running') return;
      const wind = Math.max(Number(current?.windSpeed) || 0, (Number(current?.windGusts) || 0) * 0.72);
      const level = wind > 3 ? clamp(0.08 + (wind - 3) * 0.022, 0, 0.3) : 0;
      const now = audio.context.currentTime;
      const gain = audio.wind.gain.gain;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(level, now, 0.9);
      gain.setTargetAtTime(0, now + 1.7, 0.8);
      windTimer.current = window.setTimeout(pulse, 3800 + Math.random() * 2600);
    };
    windTimer.current = window.setTimeout(pulse, 900 + Math.random() * 1800);
  }, []);

  const chirp = useCallback(() => {
    const audio = graph.current;
    const current = weatherRef.current;
    if (!audio || !enabledRef.current || audio.context.state !== 'running') return;
    const wind = Math.max(Number(current?.windSpeed) || 0, (Number(current?.windGusts) || 0) * 0.72);
    const raining = (Number(current?.precipitation) || Number(current?.rain) || 0) > 0.1;
    // If weather data has not arrived yet, do not leave the farmer in silence:
    // use a conservative daytime fallback until the farm's weather state is known.
    if (current?.isDay !== false && !raining && wind < 9) {
      const now = audio.context.currentTime;
      const oscillator = audio.context.createOscillator();
      const envelope = audio.context.createGain();
      const base = 1750 + Math.random() * 650;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(base, now);
      oscillator.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.25), now + 0.09);
      oscillator.frequency.exponentialRampToValueAtTime(base * 0.82, now + 0.22);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.2, now + 0.035);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      oscillator.connect(envelope);
      envelope.connect(audio.master);
      oscillator.start(now);
      oscillator.stop(now + 0.27);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    }
    chirpTimer.current = window.setTimeout(chirp, 8500 + Math.random() * 10500);
  }, []);

  useEffect(() => {
    const receiveWeather = (event) => {
      const next = event.detail || null;
      weatherRef.current = next;
      updateLevels();
      if (enabledRef.current) scheduleWindPulse();
    };
    const onVisibility = () => {
      const context = graph.current?.context;
      if (!context) return;
      if (document.visibilityState === 'hidden') {
        void context.suspend();
        if (chirpTimer.current) window.clearTimeout(chirpTimer.current);
        if (windTimer.current) window.clearTimeout(windTimer.current);
      } else if (enabledRef.current) {
        void context.resume().then(() => {
          updateLevels();
          chirpTimer.current = window.setTimeout(chirp, 3500 + Math.random() * 5000);
          scheduleWindPulse();
        }).catch(() => {});
      }
    };
    window.addEventListener('sarina:farm-weather', receiveWeather);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('sarina:farm-weather', receiveWeather);
      document.removeEventListener('visibilitychange', onVisibility);
      if (chirpTimer.current) window.clearTimeout(chirpTimer.current);
      if (windTimer.current) window.clearTimeout(windTimer.current);
      if (graph.current) {
        graph.current.context.close().catch(() => {});
        graph.current = null;
      }
    };
  }, [chirp, scheduleWindPulse, updateLevels]);

  const toggleAudio = async () => {
    if (enabledRef.current) {
      enabledRef.current = false;
      setEnabled(false);
      updateLevels();
      if (chirpTimer.current) window.clearTimeout(chirpTimer.current);
      if (windTimer.current) window.clearTimeout(windTimer.current);
      return;
    }
    try {
      if (!graph.current) graph.current = buildGraph();
      if (!graph.current) return;
      await graph.current.context.resume();
      if (graph.current.context.state !== 'running') throw new Error('AudioContext did not start');
      enabledRef.current = true;
      setEnabled(true);
      updateLevels();
      chirp();
      scheduleWindPulse();
    } catch {
      enabledRef.current = false;
      setEnabled(false);
    }
  };

  useEffect(() => {
    const onToggle = () => { void toggleAudio(); };
    window.addEventListener('sarina:toggle-farm-audio', onToggle);
    return () => window.removeEventListener('sarina:toggle-farm-audio', onToggle);
  }, [toggleAudio]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('sarina:farm-audio-state', { detail: enabled }));
  }, [enabled]);

  return null;

  /* Floating control is rendered in the map's DOM shell, outside the 3D canvas. */
  /*
  return (
    <div dir="rtl" style={{ position: 'absolute', left: 14, bottom: 54, zIndex: 10000, pointerEvents: 'auto' }}>
      <button type="button" onClick={toggleAudio} aria-pressed={enabled}
        aria-label={enabled ? 'خاموش کردن صدای محیط مزرعه' : 'روشن کردن صدای محیط مزرعه'}
        title={enabled ? 'خاموش کردن صدا' : 'روشن کردن صدا'}
        style={{ width: 42, height: 42, display: 'grid', placeItems: 'center', border: '0', borderRadius: '50%', background: 'transparent', color: '#ffffff', filter: 'drop-shadow(0 2px 3px #14251bcc)', cursor: 'pointer', padding: 0, WebkitTapHighlightColor: 'transparent' }}>
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9v6h4l5 4V5L8 9H4Z" />
          {enabled ? <><path d="M16 9a5 5 0 0 1 0 6" /><path d="M18.5 6.5a8.5 8.5 0 0 1 0 11" /></> : <path d="m17 9 5 6m0-6-5 6" />}
        </svg>
      </button>
    </div>
  );
  */
}
