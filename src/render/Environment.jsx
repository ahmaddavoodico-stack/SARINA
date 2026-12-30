import { useEffect, useMemo, useRef, useState } from 'react';
import { Cloud, Sky } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function solarPosition(date, latitude, longitude, utcOffsetSeconds = -date.getTimezoneOffset() * 60) {
  const day = Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000);
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const gamma = 2 * Math.PI / 365 * (day - 1 + (hour - 12) / 24);
  const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const solarTime = hour + (4 * longitude - 60 * (utcOffsetSeconds / 3600) + equation) / 60;
  const hourAngle = THREE.MathUtils.degToRad(15 * (solarTime - 12));
  const lat = THREE.MathUtils.degToRad(latitude);
  const elevation = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle));
  const azimuth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat)) + Math.PI;
  return { elevation, azimuth, solarTime };
}

function RainField({ size, y, precipitation = 0, windSpeed = 0, windDirection = 0 }) {
  const points = useRef();
  const positions = useMemo(() => {
    const values = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) {
      values[i * 3] = (Math.random() - 0.5) * size * 1.8;
      values[i * 3 + 1] = Math.random() * size * 0.75;
      values[i * 3 + 2] = (Math.random() - 0.5) * size * 1.8;
    }
    return values;
  }, [size]);
  const intensity = THREE.MathUtils.clamp(0.35 + Math.max(0, precipitation) * 0.35, 0.35, 1.8);
  const windRadians = THREE.MathUtils.degToRad(Number(windDirection) || 0);
  const driftX = Math.sin(windRadians) * Math.min(1.5, Math.max(0, windSpeed) / 24);
  const driftZ = Math.cos(windRadians) * Math.min(1.5, Math.max(0, windSpeed) / 24);
  useFrame((_, delta) => {
    const attribute = points.current?.geometry?.attributes?.position;
    if (!attribute) return;
    const values = attribute.array;
    for (let i = 0; i < values.length; i += 3) {
      values[i + 1] -= delta * size * 0.8 * intensity;
      values[i] += driftX * delta * size * 0.12;
      values[i + 2] += driftZ * delta * size * 0.12;
      if (values[i + 1] < 0) {
        values[i + 1] = size * 0.75;
        values[i] = (Math.random() - 0.5) * size * 1.8;
        values[i + 2] = (Math.random() - 0.5) * size * 1.8;
      }
    }
    attribute.needsUpdate = true;
  });
  return (
    <points ref={points} position={[0, y, 0]}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color="#c7d9e8" size={Math.max(0.035, size * 0.0012)} transparent opacity={THREE.MathUtils.clamp(0.38 + intensity * 0.24, 0.38, 0.86)} sizeAttenuation />
    </points>
  );
}

function StarField({ size, center }) {
  const positions = useMemo(() => {
    const values = [];
    let seed = 41;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 170; i++) {
      const angle = random() * Math.PI * 2;
      const height = 0.18 + random() * 0.82;
      const radius = size * (1.25 + random() * 0.35);
      values.push(center[0] + Math.cos(angle) * radius, center[1] + height * radius * 0.65, center[2] + Math.sin(angle) * radius);
    }
    return new Float32Array(values);
  }, [size, center[0], center[1], center[2]]);
  return (
    <points>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color="#fff4ce" size={Math.max(0.06, size * 0.002)} transparent opacity={0.9} sizeAttenuation />
    </points>
  );
}

/**
 * Farm-aware sky: solar position is calculated from the farm coordinates and
 * the farm's local clock supplied by Open-Meteo. Weather is optional and never
 * fabricated when the free forecast endpoint is unavailable.
 */
export default function Environment({ geometry, farmLocation, shadowMapSize }) {
  const { bbox, centroid, elevation } = geometry;
  const size = Math.max(bbox.width, bbox.depth, 40);
  const skyDistance = Math.max(500, size * 8);
  const cx = centroid[0], cz = centroid[1];
  const y0 = elevation.baseMeters;
  const sh = size * 0.9;
  const [weather, setWeather] = useState(null);
  const [clock, setClock] = useState({ date: new Date(), offset: -new Date().getTimezoneOffset() * 60 });

  useEffect(() => {
    if (!farmLocation || !Number.isFinite(farmLocation.latitude) || !Number.isFinite(farmLocation.longitude)) return undefined;
    let active = true;
    const endpoint = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(farmLocation.latitude)
      + '&longitude=' + encodeURIComponent(farmLocation.longitude)
      + '&current=weather_code,cloud_cover,precipitation,rain,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m&timezone=auto';
    const refresh = async () => {
      try {
        const response = await fetch(endpoint);
        if (!response.ok) throw new Error('Weather unavailable');
        const payload = await response.json();
        if (!active || !payload.current?.time) return;
        const localTime = new Date(payload.current.time + ':00Z');
        if (Number.isNaN(localTime.getTime())) return;
        setWeather({
          code: Number(payload.current.weather_code),
          cloud: Number(payload.current.cloud_cover),
          precipitation: Number(payload.current.precipitation),
          rain: Number(payload.current.rain),
          windSpeed: Number(payload.current.wind_speed_10m),
          windDirection: Number(payload.current.wind_direction_10m),
          windGusts: Number(payload.current.wind_gusts_10m),
          isDay: Number(payload.current.is_day) === 1,
        });
        setClock({ date: localTime, offset: Number(payload.utc_offset_seconds) || 0 });
      } catch {
        // Keep the last known weather; if none exists, show only astronomical time.
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 20 * 60 * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [farmLocation?.latitude, farmLocation?.longitude]);

  useEffect(() => {
    if (!weather || typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('sarina:farm-weather', { detail: weather }));
  }, [weather]);

  const sun = solarPosition(clock.date, farmLocation?.latitude ?? 0, farmLocation?.longitude ?? 0, clock.offset);
  const sunVector = useMemo(() => new THREE.Vector3(
    Math.sin(sun.azimuth) * Math.cos(sun.elevation),
    Math.sin(sun.elevation),
    Math.cos(sun.azimuth) * Math.cos(sun.elevation),
  ).normalize(), [sun.azimuth, sun.elevation]);
  const solarElevation = THREE.MathUtils.radToDeg(sun.elevation);
  // Keep the map readable through astronomical night; twilight is a separate
  // lighting state rather than a dimmed version of either day or night.
  const night = solarElevation < -6;
  const twilight = !night && solarElevation < 8;
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    // Defer one tick so all farmhouse lantern listeners have mounted first.
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('sarina:farm-night', { detail: { night } }));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [night]);
  const dawn = twilight && sun.solarTime < 12;
  const dusk = twilight && !dawn;
  const cloudy = weather ? weather.cloud >= 35 : false;
  const raining = weather ? (weather.precipitation > 0.1 || weather.rain > 0.1 || (weather.code >= 51 && weather.code <= 82)) : false;
  const heavyCloud = weather ? weather.cloud >= 70 || (weather.code >= 45 && weather.code <= 48) : false;
  const clearSky = weather ? weather.cloud < 22 && !raining : true;
  const sunPosition = [cx + sunVector.x * size * 2.2, y0 + sunVector.y * size * 2.2, cz + sunVector.z * size * 2.2];
  const moonPosition = [cx - sunVector.x * size * 1.75, y0 - sunVector.y * size * 1.75, cz - sunVector.z * size * 1.75];
  const lightLevel = THREE.MathUtils.clamp((sun.elevation + 0.12) * 2.6, 0.12, 1.35);
  // Intentional visual lift: the farm scene is a readable model, not a
  // photometric night simulation. Keep a strong cool key even beneath clouds.
  const moonlight = heavyCloud ? 0.62 : cloudy ? 0.76 : 0.92;
  const twilightLight = THREE.MathUtils.clamp((sun.elevation + THREE.MathUtils.degToRad(6)) * 3.2, 0.2, 0.78);
  const keyIntensity = night ? moonlight : twilight ? twilightLight : lightLevel * (heavyCloud ? 0.45 : 1.25);
  const keyColor = night ? '#b9cbed' : twilight ? (dawn ? '#ffd0a0' : '#f0a77e') : '#fff1d2';
  const ambientIntensity = night ? (heavyCloud ? 1.12 : cloudy ? 1.04 : 0.96) : twilight ? 0.62 : (heavyCloud ? 0.48 : 0.65);
  const ambientColor = night ? '#a9bfdf' : twilight ? (dawn ? '#ffe0c2' : '#f1c0a3') : '#fff8ee';
  const cloudOpacity = heavyCloud ? 0.82 : cloudy ? 0.58 : 0.3;

  return (
    <>
      <directionalLight
        position={night ? moonPosition : sunPosition}
        intensity={keyIntensity}
        color={keyColor}
        castShadow={!night}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-sh}
        shadow-camera-right={sh}
        shadow-camera-top={sh}
        shadow-camera-bottom={-sh}
        shadow-camera-near={5}
        shadow-camera-far={size * 4}
        shadow-bias={-0.0003}
      />
      {/* Broad fill light keeps trees, paths and buildings legible at night,
          including under cloud cover, without flattening the daytime shadows. */}
      <ambientLight intensity={ambientIntensity} color={ambientColor} />
      <hemisphereLight args={[
        night ? '#344b70' : twilight ? (dawn ? '#f5c7a1' : '#e8a98c') : '#fef3c7',
        night ? '#786b61' : '#785434',
        night ? 0.88 : twilight ? 0.62 : 0.55,
      ]} />
      <Sky
        distance={skyDistance}
        sunPosition={sunPosition}
        inclination={0.4}
        azimuth={0.25}
        turbidity={heavyCloud ? 12 : cloudy ? 8 : 5}
        rayleigh={night ? 0.15 : twilight ? 0.8 : 1.2}
        mieCoefficient={heavyCloud ? 0.012 : twilight ? 0.007 : 0.005}
        mieDirectionalG={0.8}
      />

      {!night && !cloudy && (
        <mesh position={sunPosition}>
          <sphereGeometry args={[size * 0.075, 24, 24]} />
          <meshBasicMaterial color={sun.elevation < 0.18 ? '#ffd08a' : '#fff2bf'} />
        </mesh>
      )}
      {night && !cloudy && (
        <>
          <mesh position={moonPosition}>
            <sphereGeometry args={[size * 0.052, 24, 24]} />
            <meshBasicMaterial color="#e7edff" />
          </mesh>
          {clearSky && <StarField size={size} center={[cx, y0, cz]} />}
        </>
      )}

      {cloudy && (
        <>
          <Cloud position={[cx - size * 0.35, y0 + size * 0.72, cz - size * 0.1]} bounds={[size * 1.5, size * 0.22, size * 0.8]} volume={Math.max(5, size * 0.12)} segments={18} opacity={cloudOpacity} speed={0.025} color={night ? '#68758c' : '#f0f2f4'} />
          <Cloud position={[cx + size * 0.38, y0 + size * 0.78, cz + size * 0.18]} bounds={[size * 1.25, size * 0.2, size * 0.75]} volume={Math.max(5, size * 0.1)} segments={16} opacity={cloudOpacity} speed={0.02} color={heavyCloud ? '#77808d' : '#ffffff'} />
        </>
      )}
      {raining && <RainField size={size} y={y0 + size * 0.42} precipitation={weather?.precipitation ?? weather?.rain ?? 0.5} windSpeed={weather?.windSpeed ?? 0} windDirection={weather?.windDirection ?? 0} />}
    </>
  );
}
