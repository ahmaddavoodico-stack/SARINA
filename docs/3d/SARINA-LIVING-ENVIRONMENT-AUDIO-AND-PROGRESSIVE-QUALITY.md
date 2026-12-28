# SARINA Living Environment: Audio and Progressive Quality

Status: first implementation committed to `main`; production build verification is pending.

## Weather-driven ambience

- `src/render/Environment.jsx` reads current model weather for the confirmed farm coordinates from Open-Meteo.
- The weather payload includes weather code, precipitation, rain, wind speed, gusts, cloud cover and daylight.
- The scene publishes the latest weather through the internal `sarina:farm-weather` event.
- Weather data is a provider model estimate, not a sensor observation. Do not label it as measured farm weather.
- `src/render/FarmAmbientAudio.jsx` subscribes to that event and exposes a farmer-controlled sound toggle and volume control.
- Audio is opt-in because mobile browsers can block audible autoplay.
- Initial ambience is synthesized with Web Audio: filtered rain/wind/water noise and short bird-like chirps. It is a functional sound-engine prototype, not a final natural field-recording library.
- Rain and wind levels follow the weather payload. Water ambience is enabled only in daylight, calm/dry conditions and only when the scene contains a water feature. Bird-like chirps are limited to daytime calm conditions.
- Audio suspends when the page becomes hidden and resumes only when the farmer previously enabled it.

## Progressive scene quality

- `src/render/PlantLayer.jsx` creates low-detail plant geometry first.
- It waits for 180 stable render frames (frames slower than 45 ms reset the stability counter) before beginning high-detail preparation.
- High-detail geometry is created one plant-model family per idle callback, rather than in one large synchronous operation.
- Devices with 4 GB or less reported memory, 4 or fewer logical CPU cores, browser data-saver enabled, or current JS heap pressure remain on low-detail geometry; detailed geometry is disposed if the budget becomes constrained.
- Nearby plants switch to high-detail geometry only after their model family is ready; distant plants retain low-detail geometry.
- Existing adaptive DPR logic remains responsible for reducing pixel cost when the device is under pressure.

## Cache boundaries and next phase

- The PWA service worker caches versioned, hashed application bundles and the app shell.
- Farm scene snapshots are persisted server-side in Supabase; the current `getMemoryCached` helper is a short-lived in-memory cache only.
- Plant high/low template arrays are currently included in the scene payload. The first progressive-quality implementation defers GPU geometry creation; it does not yet download a separate high-detail asset pack.
- Do not persist private farm dossier or sensitive farm records in a public static cache.
- Next phase: extract reusable, non-private high-detail model assets into versioned files; cache those files with bounded Cache Storage/IndexedDB quotas; load them only when network, memory and frame-time budgets permit; retain a low-detail offline fallback.
- Before enabling high-quality upgrades on very low-memory devices, add device-level profiling and test on low-end Android hardware.

## Acceptance checks

1. Map appears with low-detail plants before detailed geometry is prepared.
2. Detailed geometry is prepared incrementally only after stable rendering.
3. Low frame rate prevents or delays the upgrade; nearby plants never disappear while a model is pending.
4. Sound stays off until explicit user action.
5. Low-memory and data-saver devices do not allocate high-detail plant geometry.
5. Rain, wind, water and bird layers respond to the same farm-weather payload.
6. Audio suspends when the page is hidden.
7. No private farm dossier data is written to Cache Storage.
8. Test is performed on Android low-memory hardware before production release.
