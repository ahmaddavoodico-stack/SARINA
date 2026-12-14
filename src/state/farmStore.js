import { create } from 'zustand';
import { createFarmEngine } from '../engine/index.js';

export const farmEngine = createFarmEngine();

const useFarmStore = create((set, get) => ({
  model: null,
  farmLocation: null,
  summary: null,
  layerList: [],
  layers: {},
  warnings: [],
  errors: [],
  selectedId: null,
  hoveredId: null,
  inspector: null,
  cameraMode: 'isometric',
  cameraSeq: 0,
  heading: 45,
  placementMode: false,
  placementPoint: null,
  placementStartPoint: null,
  placementDragOffset: [0, 0],
  placementDraft: null,
  placementDragging: false,
  placementLocked: false,

  loadFarm(doc) {
    const r = farmEngine.load(doc);
    if (!r.ok) {
      set({ errors: r.errors, warnings: r.warnings });
      return r;
    }
    const layerList = farmEngine.getLayers();
    const prev = get().layers;
    const layers = {};
    for (const l of layerList) layers[l.key] = prev[l.key] ?? true;
    const latitude = Number(doc?.location?.latitude);
    const longitude = Number(doc?.location?.longitude);
    set((s) => ({
      model: farmEngine.getModel(),
      farmLocation: Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null,
      summary: farmEngine.getSummary(),
      layerList,
      layers,
      warnings: r.warnings,
      errors: [],
      selectedId: null,
      hoveredId: null,
      inspector: null,
      cameraMode: 'isometric',
      cameraSeq: s.cameraSeq + 1,
    }));
    return r;
  },

  select(id) {
    if (!id) return get().clearSelection();
    const inspector = farmEngine.getEntity(id);
    set({ selectedId: id, inspector, hoveredId: null });
  },
  clearSelection() { set({ selectedId: null, inspector: null }); },
  hover(id) { if (get().hoveredId !== id) set({ hoveredId: id }); },
  toggleLayer(key) { set((s) => ({ layers: { ...s.layers, [key]: !(s.layers[key] ?? true) } })); },
  setCameraMode(mode) { set((s) => ({ cameraMode: mode, cameraSeq: s.cameraSeq + 1 })); },
  setHeading(h) { if (get().heading !== h) set({ heading: h }); },
  beginPlacement(draft, initialPoint = [0, 0]) { set((s) => ({ placementMode: true, placementPoint: initialPoint, placementStartPoint: null, placementDragOffset: [0, 0], placementDraft: draft, placementDragging: false, placementLocked: false, cameraMode: s.cameraMode === 'isometric' ? s.cameraMode : 'isometric', cameraSeq: s.cameraMode === 'isometric' ? s.cameraSeq : s.cameraSeq + 1, selectedId: null, inspector: null })); },
  addPlacedStructure(structure) { set((s) => s.model ? { model: { ...s.model, structures: [...(s.model.structures || []), structure] } } : {}); },
  updatePlacedStructure(structure) { set((s) => s.model ? { model: { ...s.model, structures: (s.model.structures || []).map((item) => item.id === structure.id ? structure : item) } } : {}); },
  lockPlacement() { set({ placementDragging: false, placementLocked: true, placementStartPoint: null, placementDragOffset: [0, 0] }); },
  updatePlacementDraft(draft) { set((s) => ({ placementDraft: s.placementDraft ? { ...s.placementDraft, ...draft } : s.placementDraft })); },
  setPlacementPreviewPoint(point) { if (get().placementMode && !get().placementDragging && !get().placementLocked) set({ placementPoint: point }); },
  startPlacementDrag(point) { if (get().placementMode) { const current = get().placementPoint || point; set({ placementStartPoint: current, placementDragOffset: [current[0] - point[0], current[1] - point[1]], placementDragging: true, placementLocked: false }); } },
  movePlacementDrag(point) { if (get().placementMode && get().placementDragging) { const offset = get().placementDragOffset || [0, 0]; set({ placementPoint: [point[0] + offset[0], point[1] + offset[1]], placementLocked: false }); } },
  endPlacementDrag(point) { if (get().placementMode) { const offset = get().placementDragOffset || [0, 0]; set({ placementPoint: [point[0] + offset[0], point[1] + offset[1]], placementStartPoint: null, placementDragOffset: [0, 0], placementDragging: false, placementLocked: true }); } },
  cancelPlacementDrag() { if (get().placementMode) set({ placementStartPoint: null, placementDragOffset: [0, 0], placementDragging: false, placementLocked: false }); },
  cancelPlacement() { set({ placementMode: false, placementPoint: null, placementStartPoint: null, placementDragOffset: [0, 0], placementDraft: null, placementDragging: false, placementLocked: false }); },
}));

export default useFarmStore;
