import test from "node:test";
import assert from "node:assert/strict";
import { parsePostgisGeometry } from "../../src/engine/geo/postgis.js";

test("decodes the farm boundary EWKB MultiPolygon returned by PostGIS", () => {
  const ewkb = "0106000020E610000001000000010300000001000000050000000779F81F654548403AABF920F5313E40EFE036954D45484079215877E0313E40D2E7DAA2A5444840E058F093CA333E40B584CD5ABB4448400A16E327E3333E400779F81F654548403AABF920F5313E40";
  const geometry = parsePostgisGeometry(ewkb);
  assert.equal(geometry.type, "MultiPolygon");
  assert.equal(geometry.coordinates.length, 1);
  assert.equal(geometry.coordinates[0][0].length, 5);
  assert.ok(Math.abs(geometry.coordinates[0][0][0][0] - 48.5421485866) < 1e-8);
  assert.ok(Math.abs(geometry.coordinates[0][0][0][1] - 30.1951466188) < 1e-8);
});

test("accepts GeoJSON strings and unwraps Features", () => {
  const geometry = parsePostgisGeometry(JSON.stringify({
    type: "Feature",
    properties: {},
    geometry: { type: "Point", coordinates: [48.5, 30.2] },
  }));
  assert.deepEqual(geometry, { type: "Point", coordinates: [48.5, 30.2] });
});

test("returns null for malformed geometry instead of crashing the map", () => {
  assert.equal(parsePostgisGeometry("not-a-geometry"), null);
  assert.equal(parsePostgisGeometry(null), null);
});
