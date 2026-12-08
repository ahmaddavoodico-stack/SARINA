# SARINA Farm Scene Engine — Reference Mission

Status: prototype specification; not connected to production and not yet approved for production use.

## Mission

Build the first high-quality, reusable, interactive isometric farm scene standard for SARINA. The first design exercise is the Sabz Nasehi pilot farm. The result must be a maintainable scene package that a lower-cost AI worker can later populate from new farm data without redesigning the engine.

The AI design agent is a remote production collaborator, not a runtime dependency. SARINA must not call a costly generative model every time a farmer opens the map. Generate and review once, save versioned artifacts, then render the saved package locally in the browser.

## Non-negotiable truth and geometry rules

1. Geographic source data is authoritative. Never move, rotate, stretch, simplify, or invent real farm boundaries, trees, roads, canals, drains, or buildings to improve the composition.
2. Keep geographic coordinates and display transforms separate. Any visual framing/orientation transform must be reversible and presentation-only. Preserve source coordinates and provenance on every geospatial object.
3. Distinguish confirmed, unverified, and proposed objects. Concept buildings must be visibly labelled as proposed. Never turn a concept placeholder into a factual GIS feature.
4. The farm's aspect ratio may be visually framed with camera, ground platform, background composition, and camera target. Do not alter the actual parcel geometry.
5. Never infer individual tree positions from tree counts. If only count/spacing/row pattern is known, represent the planting as a declared pattern or group, with confidence and provenance, not fabricated survey coordinates.
6. Keep private farmer identity/contact details out of external design prompts. Send only the minimum scene data needed and only after explicit approval.

## Required interactive scene

- Real parcel outline and terrain platform, including long/narrow/irregular parcels; the camera must frame a narrow elongated parcel elegantly without changing its shape.
- Geographic context around the parcel: only sourced roads, waterways, canals, drains, and neighboring context; label source and confidence.
- GIS-derived roads, waterways, irrigation channels, drainage and verified building footprints with original geometry and source identifiers.
- Farm assets: trees, crop rows, houses, warehouses, greenhouses, pumps, wells, reservoirs, fences, gates, and other registered assets.
- Crop and vegetation layers: species/cultivar, age/size where known, count, planting layout, row direction, spacing, mixed cropping, understory/ground cover, and crop stage. Use efficient instancing for repeated trees.
- Cultivation geometry: furrows, raised beds, ridges, irrigation direction and zones, only when supplied or confirmed.
- Lighting: daylight, night, sun direction, soft shadows; weather states (clear/cloudy/rain) driven by SARINA weather context, not fabricated forecast data.
- Attractive but restrained surrounding landscape. Decorative context must be on a separate layer and must never be confused with farm facts.
- Interaction: smooth orbit/rotation, zoom, pan, fit-to-farm, camera fly-in/ground-level mode, reset view, and object picking for every tree/structure/feature with stable IDs and linked metadata.
- Mobile-first performance and graceful fallback for low-end devices.

## Performance requirements

- Browser-side rendering of saved artifacts; no AI generation on page load.
- Use instancing, geometry/material reuse, compressed textures, lightweight meshes, frustum culling, progressive asset loading, and distance-based LOD.
- Avoid expensive real-time global illumination, excessive shadows, unnecessary post-processing, and per-frame geometry reconstruction.
- Include a low-power/mobile quality preset.
- Provide measurable budgets: initial scene payload target <= 5 MB excluding optional high-detail assets; target <= 100k visible triangles at overview distance; progressively load higher detail only when the camera approaches. Report actual sizes and counts rather than claiming targets were met.

## Deliverables

1. scene.glb (or a small set of optimized GLBs) for reusable 3D assets/geometry.
2. scene.json with stable object IDs, semantic types, source references, confidence/status, geographic coordinates where applicable, display transforms, planting patterns, material/lighting/weather configuration, camera presets, and asset references.
3. A React Three Fiber reference viewer and source code, including picking, orbit/zoom/pan, fly-in, fit-to-farm, responsive sizing, and mobile quality mode.
4. An adapter contract showing how SARINA's existing FarmTerrain3D/FarmMapBuilder data can map to the scene schema. Do not replace the production renderer in this experiment.
5. A validation report covering geographic fidelity, object-ID round trips, interactions, payload size, mobile performance, and known gaps.
6. A versioned, reusable design system: materials, tree/building asset library, lighting presets, camera rules, scene schema, and a concise worker prompt/instructions for future low-cost agents.

## Scene schema contract (minimum)

Each object must have:
- id: stable source or generated identifier
- kind: semantic object type
- geometry: coordinates or asset reference; never only a screen-space guess for a real GIS object
- source: provider/table/record or farmer_reported / concept
- status: confirmed | unverified | proposed
- confidence: numeric or categorical confidence when available
- properties: species/cultivar, age, dimensions, planting pattern, material, etc.
- interaction: selectable flag and linked record key
- lod: optional low/medium/high asset references

The scene must support incremental patches (add, update, remove) addressed by stable object ID. A change to one tree or building must not require rebuilding the entire scene.

## Acceptance test — Sabz Nasehi pilot

Use the actual farm data only inside an approved, private workspace. Do not fabricate missing data. The test must prove:

- The long/narrow parcel is composed elegantly while retaining its exact boundary geometry and area.
- GIS roads, canals, drains and buildings retain source geometry and IDs.
- Date palms, banana plants and clover/understory are represented only to the precision supported by the farm records.
- Furrow/ridge layout appears only if confirmed or explicitly marked conceptual.
- Confirmed and proposed buildings are visually distinguishable.
- A user can rotate, zoom, pan, fly into the farm, select an individual object, inspect its linked metadata, and return to overview.
- Weather and day/night states can change without regenerating the scene.
- The viewer remains usable on a mid-range mobile device.
- Exported code builds outside the vendor platform and can be adapted to SARINA without requiring a paid vendor runtime.
- Reopening the farm loads the saved scene package; it does not regenerate the map.

## Agent execution brief (paste into a 3D coding agent)

You are the 3D scene engineering team for SARINA. Build a polished, realistic, architectural isometric farm viewer in React Three Fiber. Do not create a static illustration. Work in a browser-previewable project and deliver editable source code.

Create a reusable farm-scene engine, not a one-off picture. Separate geographic truth from visual composition. Preserve every supplied coordinate, polygon, feature ID, tree ID, source, confidence and confirmation status exactly. Never invent or reposition geospatial facts. For a long narrow parcel, improve visual balance through camera framing, terrain platform, surrounding composition and camera presets only.

The scene must support terrain, sourced GIS context, roads, waterways, canals, drains, buildings, date palms, banana plants, mixed understory, furrows/ridges, day/night, weather states, mobile optimization, smooth orbit/zoom/pan, fly-in navigation and per-object picking. Use instancing and LOD for repeated vegetation. Use stable IDs and metadata links for all selectable objects. Add incremental scene patch support so a future low-cost worker can update only changed objects.

Deliver source code, scene JSON schema, GLB assets, a sample scene, a SARINA adapter contract, build instructions, and a validation report. Clearly label every unsupported or conceptual feature. Do not use proprietary runtime dependencies that prevent us from hosting the exported project ourselves. Do not claim completion for any acceptance test that has not been run.

First inspect the project requirements and propose a short implementation plan. Then build a working prototype and verify it in the browser. Do not publish or connect to SARINA production.
