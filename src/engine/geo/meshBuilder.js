/**
 * Minimal indexed triangle-mesh builder with smooth vertex normals.
 * Output arrays are plain typed arrays so the same data can be tested in Node
 * and uploaded to three.js BufferGeometry by the renderer.
 *
 * Winding is controlled explicitly: every face is oriented to agree with a
 * caller-supplied "hint" direction (e.g. up for ground, outward for walls),
 * so no caller has to reason about CCW/CW conventions.
 */
export class MeshBuilder {
  constructor() {
    this.positions = [];
    this.indices = [];
  }

  get vertexCount() {
    return this.positions.length / 3;
  }

  vertex(x, y, z) {
    this.positions.push(x, y, z);
    return this.vertexCount - 1;
  }

  /** Add a triangle, flipping its winding if needed so it faces `hint`. */
  triFacing(a, b, c, hint = [0, 1, 0]) {
    const p = this.positions;
    const i = a * 3, j = b * 3, k = c * 3;
    const ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], uz = p[j + 2] - p[i + 2];
    const vx = p[k] - p[i], vy = p[k + 1] - p[i + 1], vz = p[k + 2] - p[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * hint[0] + ny * hint[1] + nz * hint[2] >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }

  /**
   * Connect two equal-length polylines of 3D points with a triangle strip.
   * lineA[i] and lineB[i] are neighbours across the strip.
   * @returns {{a:number[], b:number[]}} vertex indices used for each line
   */
  strip(lineA, lineB, hint = [0, 1, 0]) {
    const ia = lineA.map((p) => this.vertex(p[0], p[1], p[2]));
    const ib = lineB.map((p) => this.vertex(p[0], p[1], p[2]));
    for (let i = 0; i < lineA.length - 1; i++) {
      this.triFacing(ia[i], ib[i], ib[i + 1], hint);
      this.triFacing(ia[i], ib[i + 1], ia[i + 1], hint);
    }
    return { a: ia, b: ib };
  }

  /** Merge another builder's geometry into this one. */
  append(other) {
    const base = this.vertexCount;
    for (const v of other.positions) this.positions.push(v);
    for (const k of other.indices) this.indices.push(k + base);
    return this;
  }

  isEmpty() {
    return this.indices.length === 0;
  }

  toArrays() {
    const n = this.vertexCount;
    const normals = new Float32Array(n * 3);
    const pos = this.positions;
    const idx = this.indices;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const v of [a, b, c]) {
        normals[v] += nx; normals[v + 1] += ny; normals[v + 2] += nz;
      }
    }
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      const l = Math.hypot(normals[o], normals[o + 1], normals[o + 2]) || 1;
      normals[o] /= l; normals[o + 1] /= l; normals[o + 2] /= l;
    }
    const indices = n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
    return { positions: new Float32Array(pos), normals, indices };
  }
}