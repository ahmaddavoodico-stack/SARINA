/** Convert a MeshBuilder into a plain { positions, normals, indices, count } record. */
export function finish(builder) {
  const a = builder.toArrays();
  return { ...a, triangleCount: a.indices.length / 3 };
}