/**
 * Column-major 4x4 transform helpers. Output layout matches three.js
 * Matrix4.elements, so arrays can be copied straight into InstancedMesh buffers.
 */
export function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

/**
 * Compose T * Ry(yaw) * Rx(pitch) * Rz(roll) * S.
 * @param {number[]} p position [x,y,z]
 * @param {{yaw?:number,pitch?:number,roll?:number}} r radians
 * @param {number[]} s scale [sx,sy,sz]
 * @param {Float32Array} out optional destination (16 floats)
 */
export function compose(p, r = {}, s = [1, 1, 1], out = new Float32Array(16)) {
  const { yaw = 0, pitch = 0, roll = 0 } = r;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cz = Math.cos(roll), sz = Math.sin(roll);

  // R = Ry * Rx * Rz (row-major form)
  const r00 = cy * cz + sy * sx * sz;
  const r01 = -cy * sz + sy * sx * cz;
  const r02 = sy * cx;
  const r10 = cx * sz;
  const r11 = cx * cz;
  const r12 = -sx;
  const r20 = -sy * cz + cy * sx * sz;
  const r21 = sy * sz + cy * sx * cz;
  const r22 = cy * cx;

  // Apply scale to the columns of R, then translation.
  out[0] = r00 * s[0]; out[1] = r10 * s[0]; out[2] = r20 * s[0]; out[3] = 0;
  out[4] = r01 * s[1]; out[5] = r11 * s[1]; out[6] = r21 * s[1]; out[7] = 0;
  out[8] = r02 * s[2]; out[9] = r12 * s[2]; out[10] = r22 * s[2]; out[11] = 0;
  out[12] = p[0]; out[13] = p[1]; out[14] = p[2]; out[15] = 1;
  return out;
}

/** Pack an array of Float32Array(16) matrices into one contiguous buffer. */
export function packMatrices(list) {
  const out = new Float32Array(list.length * 16);
  for (let i = 0; i < list.length; i++) out.set(list[i], i * 16);
  return out;
}