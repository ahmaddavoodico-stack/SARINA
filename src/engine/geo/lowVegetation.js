/**
 * SARINA low-vegetation candidate detector (RGB satellite imagery).
 *
 * Produces provisional pixel-space shrub/ground-cover clusters only. It does
 * not claim species identity, field verification, or metre coordinates.
 * Caller must supply calibrated image pixels and a pixel-to-local transform.
 */
function clamp01(value) { return Math.max(0, Math.min(1, value)); }

export function detectLowVegetationClusters(image, options = {}) {
  const width = Number(image?.width), height = Number(image?.height);
  const data = image?.data;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
    || !data || data.length < width * height * 3) {
    return { status: "invalid_input", candidates: [], counts: { candidates: 0, pixels: 0 } };
  }

  const minPixels = Math.max(1, Math.floor(options.minPixels ?? 5));
  const maxPixels = Math.max(minPixels, Math.floor(options.maxPixels ?? 1800));
  const greenExcessMin = Number.isFinite(options.greenExcessMin) ? options.greenExcessMin : 12;
  const brightnessMin = Number.isFinite(options.brightnessMin) ? options.brightnessMin : 35;
  const palmCrowns = Array.isArray(options.palmCrowns) ? options.palmCrowns : [];
  const excluded = new Uint8Array(width * height);
  const mask = new Uint8Array(width * height);
  const seen = new Uint8Array(width * height);

  for (const crown of palmCrowns) {
    const cx = Number(crown.x), cy = Number(crown.y), radius = Math.max(0, Number(crown.radiusPx) || 0);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || radius <= 0) continue;
    const minX = Math.max(0, Math.floor(cx - radius)), maxX = Math.min(width - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius)), maxY = Math.min(height - 1, Math.ceil(cy + radius));
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) excluded[y * width + x] = 1;
    }
  }

  for (let index = 0; index < width * height; index++) {
    if (excluded[index]) continue;
    const offset = index * 4;
    const red = Number(data[offset]), green = Number(data[offset + 1]), blue = Number(data[offset + 2]);
    if (![red, green, blue].every(Number.isFinite)) continue;
    const brightness = (red + green + blue) / 3;
    const greenExcess = green - (red + blue) / 2;
    if (brightness >= brightnessMin && greenExcess >= greenExcessMin) mask[index] = 1;
  }

  const candidates = [];
  const queue = new Int32Array(width * height);
  let totalPixels = 0;
  for (let seed = 0; seed < mask.length; seed++) {
    if (!mask[seed] || seen[seed]) continue;
    let head = 0, tail = 0;
    queue[tail++] = seed;
    seen[seed] = 1;
    let sumX = 0, sumY = 0, sumGreen = 0, minX = width, minY = height, maxX = 0, maxY = 0;
    while (head < tail) {
      const current = queue[head++];
      const x = current % width, y = Math.floor(current / width);
      const offset = current * 4;
      const red = Number(data[offset]), green = Number(data[offset + 1]), blue = Number(data[offset + 2]);
      sumX += x; sumY += y; sumGreen += green - (red + blue) / 2;
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (mask[next] && !seen[next]) { seen[next] = 1; queue[tail++] = next; }
      }
    }
    if (tail < minPixels || tail > maxPixels) continue;
    totalPixels += tail;
    const meanGreenExcess = sumGreen / tail;
    const compactness = tail / Math.max(1, (maxX - minX + 1) * (maxY - minY + 1));
    candidates.push({
      candidateId: "LOWVEG-" + candidates.length.toString().padStart(5, "0"),
      pixel: { x: sumX / tail, y: sumY / tail },
      boundsPx: { minX, minY, maxX, maxY },
      pixelCount: tail,
      meanGreenExcess,
      compactness,
      confidence: Number(clamp01((meanGreenExcess / 70) * (0.65 + 0.35 * compactness)).toFixed(3)),
      assetType: "low_vegetation_cluster",
      detectionStatus: "satellite_candidate",
      requiresReview: true,
    });
  }
  return {
    status: "candidate_detection",
    candidates,
    counts: { candidates: candidates.length, pixels: totalPixels },
    limitations: ["rgb_only", "pixel_space_only", "species_unresolved", "requires_satellite_calibration_and_review"],
  };
}
