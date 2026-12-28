import { useCallback, useEffect, useRef, useState } from 'react';
import { Html } from '@react-three/drei';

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
  const [volume, setVolume] = useState(45);
  const [weather, setWeather] = useState(null);
  const graph = useRef(null);
  const chirpTimer = useRef(null);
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
    audio.wind.gain.gain.setTargetAtTime(windLevel, now, 1.1);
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
      setWeather(next);
      updateLevels();
    };
    const onVisibility = () => {
      const context = graph.current?.context;
      if (!context) return;
      if (document.visibilityState === 'hidden') {
        void context.suspend();
        if (chirpTimer.current) window.clearTimeout(chirpTimer.current);
      } else if (enabledRef.current) {
        void context.resume().then(() => {
          updateLevels();
          chirpTimer.current = window.setTimeout(chirp, 3500 + Math.random() * 5000);
        }).catch(() => {});
      }
    };
    window.addEventListener('sarina:farm-weather', receiveWeather);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('sarina:farm-weather', receiveWeather);
      document.removeEventListener('visibilitychange', onVisibility);
      if (chirpTimer.current) window.clearTimeout(chirpTimer.current);
      if (graph.current) {
        graph.current.context.close().catch(() => {});
        graph.current = null;
      }
    };
  }, [chirp, updateLevels]);

  const toggleAudio = async () => {
    if (enabledRef.current) {
      enabledRef.current = false;
      setEnabled(false);
      updateLevels();
      if (chirpTimer.current) window.clearTimeout(chirpTimer.current);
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
    } catch {
      enabledRef.current = false;
      setEnabled(false);
    }
  };

  const changeVolume = (event) => {
    const next = Number(event.target.value);
    volumeRef.current = next;
    setVolume(next);
    updateLevels();
  };

  const weatherLabel = weather
    ? ((Number(weather.precipitation) > 0.1 || Number(weather.rain) > 0.1) ? 'باران' : (Number(weather.windSpeed) >= 8 ? 'باد' : 'صدای محیط'))
    : 'هواشناسی در انتظار · صدای پرندگان';

  return (
    <Html fullscreen zIndexRange={[30, 0]}>
      <div dir="rtl" style={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', alignItems: 'center', gap: 7, padding: '7px 9px', borderRadius: 14, background: '#ffffffed', border: '1px solid #cbd9c8', boxShadow: '0 2px 10px #203b2825', color: '#294a34', font: '700 11px system-ui', pointerEvents: 'auto' }}>
        <button type="button" onClick={toggleAudio} aria-pressed={enabled} title={enabled ? 'خاموش کردن صدای مزرعه' : 'روشن کردن صدای مزرعه'}
          style={{ border: 0, borderRadius: 10, background: enabled ? '#236b3d' : '#edf4eb', color: enabled ? '#fff' : '#31543c', padding: '8px 10px', font: 'inherit', whiteSpace: 'nowrap' }}>
          {enabled ? '🔊 صدای مزرعه روشن' : '🔈 صدای مزرعه خاموش'}
        </button>
        <span style={{ whiteSpace: 'nowrap', opacity: 0.78 }}>{weatherLabel}</span>
        {enabled && <input aria-label="میزان صدای مزرعه" title="میزان صدا" type="range" min="0" max="80" value={volume} onChange={changeVolume} style={{ width: 62, accentColor: '#39834f' }} />}
      </div>
    </Html>
  );
}
