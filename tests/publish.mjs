// The ArcGIS Online copy: keys, field fitting, ring directions, what changes, and the safety stop.   node tests/publish.mjs
import assert from "node:assert";
import { finish, plan, toEsri } from "../scripts/publish-gis.mjs";

const row = (TIP_ID, Title, o) => ({ geometry: null, attributes: { TIP_ID, Title, TIP_Cycles: "27–30", Funding_Type: "", Revision: null, Review_Status: "x".repeat(99), TIP_Cost: "12.5", ...o } });
const rows = finish("TIP_Items_Not_Mapped", [row("B", "z"), row("A", "b"), row("A", "a")], 5);
assert.deepEqual(rows.map(r => r.attributes.Project_Key).sort(), ["A", "A#2", "B"]);
assert.equal(rows[0].attributes.Review_Status.length, 60);
assert.deepEqual([rows[0].attributes.Funding_Type, rows[0].attributes.TIP_Cost, rows[0].attributes.Updated], [null, 12.5, 5]);
assert.throws(() => finish("TIP_Items_Not_Mapped", [{ geometry: null, attributes: { TIP_ID: "A", Title: "a" } }], 5), /no value/);

const p = plan("x", rows, new Map([["A", 1], ["old", 2]]));
assert.deepEqual([p.adds.length, p.updates.length, p.deletes], [2, 1, [2]]);
assert.throws(() => plan("x", rows, new Map([...Array(12).keys()].map(i => ["k" + i, i]))), /Nothing was changed/);

const area = r => r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + (a - x) * (b + y); }, 0);
const outer = [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], hole = [[1, 1], [1, 2], [2, 2], [2, 1], [1, 1]];
for (const c of [[outer, hole], [outer.toReversed(), hole.toReversed()]]) {
  const e = toEsri({ type: "MultiPolygon", coordinates: [c, c] }, 4326);
  assert.deepEqual(e.rings.map(r => area(r) > 0), [true, false, true, false]);
}
const [[[x, y]]] = toEsri({ type: "LineString", coordinates: [[-72, 41.5], [-71, 41]] }, 102100).paths;
assert(Math.abs(x + 8015003.34) < 1 && Math.abs(y - 5086400) < 1500, `${x} ${y}`);
assert.throws(() => toEsri({ type: "LineString", coordinates: [] }, 2234), /coordinate system/);
console.log("ok");
