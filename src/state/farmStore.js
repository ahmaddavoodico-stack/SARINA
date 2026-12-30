import { create } from 'zustand';
import { createFarmEngine } from '../engine/index.js';

export const farmEngine = createFarmEngine();

const useFarmStore = create((set, get) => ({
  model: null,
  sceneCacheKey: null,
  sceneCacheLoadedAt: 0,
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
  placementTransformMode: 'translate',
  placementDragging: false,
  placementLocked: false,
  gizmoDragging: false,
  pipeDrawingMode: false,
  pipeDraftPoints: [],
  expectedStructureNames: [],
  expectedStructureInventoryLoaded: false,

  clearFarmScene() {
    farmEngine.clear();
    set({
      model: null,
      sceneCacheKey: null,
      sceneCacheLoadedAt: 0,
      farmLocation: null,
      summary: null,
      layerList: [],
      layers: {},
      warnings: [],
      errors: [],
      selectedId: null,
      hoveredId: null,
      inspector: null,
      placementMode: false,
      placementPoint: null,
      placementStartPoint: null,
      placementDraft: null,
      placementTransformMode: 'translate',
      placementDragging: false,
      placementLocked: false,
      gizmoDragging: false,
      pipeDrawingMode: false,
      pipeDraftPoints: [],
      expectedStructureNames: [],
      expectedStructureInventoryLoaded: false,
    });
  },

  invalidateSceneCache() { set({ sceneCacheKey: null, sceneCacheLoadedAt: 0 }); },
  loadFarm(doc, sceneCacheKey = null) {
    if (sceneCacheKey && get().sceneCacheKey === sceneCacheKey && get().model && Date.now() - get().sceneCacheLoadedAt < 5 * 60 * 1000) {
      return { ok: true, warnings: get().warnings, errors: [] };
    }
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
      model: { ...farmEngine.getModel(), buriedPipes: Array.isArray(doc?.buriedPipes) ? doc.buriedPipes : [] },
      sceneCacheKey,
      sceneCacheLoadedAt: Date.now(),
      farmLocation: Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null,
      summary: farmEngine.getSummary(),
      layerList,
      layers,
      warnings: r.warnings,
      errors: [],
      selectedId: null,
      hoveredId: null,
      inspector: null,
      pipeDrawingMode: false,
      gizmoDragging: false,
      pipeDraftPoints: [],
      expectedStructureNames: [],
      expectedStructureInventoryLoaded: false,
      cameraMode: 'isometric',
      cameraSeq: s.cameraSeq + 1,
    }));
    return r;
  },

  updatePlantPhenology(plantId, observation) {
    const result = farmEngine.updatePlantPhenology(plantId, observation);
    if (!result.ok) return result;
    set({ model: { ...farmEngine.getModel(), buriedPipes: get().model?.buriedPipes ?? [] }, summary: farmEngine.getSummary(), inspector: get().selectedId === plantId ? farmEngine.getEntity(plantId) : get().inspector });
    return { ...result, document: farmEngine.getDocument() };
  },

  updatePlantPhenologyForecast(plantId, input) {
    const result = farmEngine.updatePlantPhenologyForecast(plantId, input);
    if (!result.ok) return result;
    set({ model: { ...farmEngine.getModel(), buriedPipes: get().model?.buriedPipes ?? [] }, summary: farmEngine.getSummary(), inspector: get().selectedId === plantId ? farmEngine.getEntity(plantId) : get().inspector });
    return { ...result, document: farmEngine.getDocument() };
  },

  select(id) {
    if (!id) return get().clearSelection();
    const inspector = farmEngine.getEntity(id);
    set({ selectedId: id, inspector, hoveredId: null });
  },
  // Select a map asset to reveal its 3D action controls without opening the details inspector.
  selectForActions(id) { set({ selectedId: id || null, inspector: null, hoveredId: null }); },
  clearSelection() { set({ selectedId: null, inspector: null }); },
  hover(id) { if (get().hoveredId !== id) set({ hoveredId: id }); },
  toggleLayer(key) { set((s) => ({ layers: { ...s.layers, [key]: !(s.layers[key] ?? true) } })); },
  setCameraMode(mode) {
    if (mode !== 'isometric' && mode !== 'firstPerson') return;
    set((s) => ({ cameraMode: mode, cameraSeq: s.cameraSeq + 1 }));
  },
  setHeading(h) { if (get().heading !== h) set({ heading: h }); },
  beginPlacement(draft, initialPoint = [0, 0]) { set({ placementMode: true, placementPoint: initialPoint, placementStartPoint: null, placementDragOffset: [0, 0], placementDraft: draft, placementTransformMode: 'translate', placementDragging: false, placementLocked: false, gizmoDragging: false, selectedId: null, inspector: null }); },
  setGizmoDragging(active) { set({ gizmoDragging: Boolean(active) }); },
  setPlacementTransformMode(mode) { if (['translate', 'scale', 'rotate'].includes(mode)) set({ placementTransformMode: mode }); },
  commitPlacementTransform(point, yawRad, scale) {
    set((s) => s.placementDraft ? ({
      placementPoint: point,
      placementDraft: { ...s.placementDraft, yawRad, scale },
      placementLocked: true,
      placementDragging: false,
      gizmoDragging: false,
    }) : {});
  },
  addPlacedStructure(structure) { set((s) => s.model ? { model: { ...s.model, structures: [...(s.model.structures || []), structure] } } : {}); },
  updatePlacedStructure(structure) {
    let replaced = false;
    set((s) => {
      if (!s.model) return {};
      const targetAssetId = String(structure.assetId || structure.id || "").replace(/^asset-/, "");
      const structures = (s.model.structures || []).reduce((next, item) => {
        const itemAssetId = String(item.assetId || item.id || "").replace(/^asset-/, "");
        const matches = item.id === structure.id || (targetAssetId && itemAssetId === targetAssetId);
        if (!matches) { next.push(item); return next; }
        if (!replaced) {
          next.push({ ...item, ...structure, id: structure.id, assetId: targetAssetId });
          replaced = true;
        }
        return next;
      }, []);
      if (!replaced) return {};
      return { model: { ...s.model, structures } };
    });
    return replaced;
  },
  lockPlacement() { set({ placementDragging: false, placementLocked: true, placementStartPoint: null, placementDragOffset: [0, 0] }); },
  updatePlacementDraft(draft) { set((s) => ({ placementDraft: s.placementDraft ? { ...s.placementDraft, ...draft } : s.placementDraft })); },
  setPlacementPreviewPoint(point) { if (get().placementMode && !get().placementDragging && !get().placementLocked) set({ placementPoint: point }); },
  startPlacementDrag(point) { if (get().placementMode) { const current = get().placementPoint || point; set({ placementStartPoint: current, placementDragOffset: [current[0] - point[0], current[1] - point[1]], placementDragging: true, placementLocked: false }); } },
  movePlacementDrag(point) { if (get().placementMode && get().placementDragging) { const offset = get().placementDragOffset || [0, 0]; set({ placementPoint: [point[0] + offset[0], point[1] + offset[1]], placementLocked: false }); } },
  endPlacementDrag(point) { if (get().placementMode) { const offset = get().placementDragOffset || [0, 0]; set({ placementPoint: [point[0] + offset[0], point[1] + offset[1]], placementStartPoint: null, placementDragOffset: [0, 0], placementDragging: false, placementLocked: true }); } },
  cancelPlacementDrag() { if (get().placementMode) set({ placementStartPoint: null, placementDragOffset: [0, 0], placementDragging: false, placementLocked: false }); },
  cancelPlacement() { set({ placementMode: false, placementPoint: null, placementStartPoint: null, placementDragOffset: [0, 0], placementDraft: null, placementTransformMode: 'translate', placementDragging: false, placementLocked: false, gizmoDragging: false }); },
  setPipeDrawingMode(active) { set({ pipeDrawingMode: Boolean(active), pipeDraftPoints: [], selectedId: null, inspector: null, placementMode: false, placementPoint: null, placementDraft: null, placementDragging: false, placementLocked: false, gizmoDragging: false }); },
  registerExpectedStructureNames(names) { set((s) => { const merged = [...(s.expectedStructureNames || []), ...(Array.isArray(names) ? names : [])].map((name) => String(name || '').trim()).filter(Boolean); return { expectedStructureNames: [...new Set(merged)] }; }); },
  setExpectedStructureInventoryLoaded(loaded) { set({ expectedStructureInventoryLoaded: Boolean(loaded) }); },
  addPipeDraftPoint(point) { set((s) => s.pipeDrawingMode ? { pipeDraftPoints: [...s.pipeDraftPoints, point] } : {}); },
  undoPipeDraftPoint() { set((s) => ({ pipeDraftPoints: s.pipeDraftPoints.slice(0, -1) })); },
  clearPipeDraft() { set({ pipeDraftPoints: [] }); },
  addBuriedPipe(pipe) { set((s) => s.model ? { model: { ...s.model, buriedPipes: [...(s.model.buriedPipes || []), pipe] }, pipeDraftPoints: [], pipeDrawingMode: false } : { pipeDraftPoints: [], pipeDrawingMode: false }); },
}));

export default useFarmStore;
