// Copies the projects on the map into SECOG's ArcGIS Online feature layer. Setup and field notes: GIS-LAYER.md
// It opens index.html in a browser and reads the records the page built, so the layer always follows the map's own rules.
// Environment: ARCGIS_LAYER_URL (…/FeatureServer), ARCGIS_CLIENT_ID, ARCGIS_CLIENT_SECRET. Without them, or with DRY_RUN=true, it only prints counts.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCHEMA = JSON.parse(await readFile(path.join(ROOT, "scripts", "gis-schema.json"), "utf8"));

// Runs inside the page: uses the page's own state and functions.
export function rowsFromPage() {
  const day = v => v && new Date(v).getUTCFullYear() >= 1990 ? v : null;   // CTDOT uses 1900-01-01 as a placeholder
  const of = p => state.records.filter(r => r.program === p);
  const fund = (r, k) => r.fund ? fv(r.fund, k) : null;
  return {
    Capital_Projects: of("capital").map(r => {
      const last = r.tipCycles[r.tipCycles.length - 1];
      return { geometry: r.geom, attributes: {
        Project_No: r.number, Title: r.title, Description: r.description, TIP_Status: tipStatusText(r), TIP_Cycles: r.tipCycles.join(", "),
        TIP_Cost: last ? r.tipLines.filter(x => x.cycle === last).reduce((s, x) => s + x.cost, 0) : null,
        Phase: r.phase, Stage: r.group, Scope: r.scopeClass, Region_Towns: r.towns.join(", "), All_Towns: r.a.Towns, Routes: r.routes,
        Total_Estimate: r.cost, Advertise_Date: day(advDate(r)), Federal_FY: r.fy.FFY, State_FY: r.fy.SFY, Est_Completion: day(r.a.EstConstrCompletionDate),
        Funds_Total: fund(r, "ProjectTotalFunds"), Funds_Federal: fund(r, "FederalTotalFunds"), Funds_State: fund(r, "StateTotalFunds"), Funds_Other: fund(r, "OtherTotalFunds") } };
    }),
    LOTCIP_Projects: of("lotcip").map(r => ({ geometry: r.geom, attributes: {
      Project_No: r.number, Title: r.title, Town: r.towns.join(", "), Project_Type: r.group, Status: r.phase, Application_Cost: r.cost } })),
    Resurfacing_Projects: of("mrp").map(r => ({ geometry: r.geom, attributes: {
      Project_No: r.number, Title: r.title, Region_Towns: r.towns.join(", "), Route: r.a.Route, Program_Year: r.a.Year, Status: r.phase,
      Lane_Miles: r.laneMiles, Contractor: r.a.Contractor } })),
    TIP_Items_Not_Mapped: state.tipItems.map(i => ({ geometry: null, attributes: {
      TIP_ID: i.id, Title: i.title, TIP_Cycles: i.cycles.join(", "), Funding_Type: i.type, Revision: i.revision, Review_Status: i.status, TIP_Cost: i.cost } }))
  };
}

// Fit values to the layer's fields and give every record a key that stays the same from run to run.
export function finish(name, rows, now) {
  const seen = {}, F = SCHEMA[name].fields;
  return rows.slice().sort((a, b) => a.attributes.Title < b.attributes.Title ? -1 : 1).map(({ geometry, attributes }) => {
    const no = attributes.Project_No || attributes.TIP_ID || attributes.Title;
    seen[no] = (seen[no] || 0) + 1;
    const all = { ...attributes, Project_Key: no + (seen[no] > 1 ? "#" + seen[no] : ""), Updated: now }, out = {};
    for (const [k, type] of Object.entries(F)) {
      const v = all[k];
      if (v === undefined) throw new Error(`${name}: no value for ${k}`);
      if (v === null || v === "") out[k] = null;
      else if (type.startsWith("str")) out[k] = String(v).slice(0, +type.slice(4));
      else if (Number.isFinite(+v)) out[k] = type === "int32" ? Math.round(+v) : +v;
      else out[k] = null;
    }
    return { geometry, attributes: out };
  });
}

// GeoJSON (longitude/latitude) to Esri JSON in the layer's own coordinates. Esri wants outer rings clockwise and holes counter-clockwise.
export function toEsri(g, wkid) {
  if (!g) return undefined;
  const R = 6378137, web = wkid === 102100 || wkid === 3857;
  if (!web && wkid !== 4326) throw new Error("Unexpected layer coordinate system " + wkid);
  const pt = ([x, y]) => web ? [R * x * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + y * Math.PI / 360))] : [x, y];
  const clockwise = r => r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + (x2 - x) * (y2 + y); }, 0) > 0;
  const spatialReference = { wkid };
  if (/Polygon/.test(g.type)) {
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    return { spatialReference, rings: polys.flatMap(p => p.map((r, i) => { const q = r.map(pt); return clockwise(q) === (i === 0) ? q : q.reverse(); })) };
  }
  return { spatialReference, paths: (g.type === "LineString" ? [g.coordinates] : g.coordinates).map(l => l.map(pt)) };
}

// What to add, change and remove so the layer matches the map. existing = Map of Project_Key -> OBJECTID
export function plan(name, rows, existing) {
  if (existing.size >= 10 && rows.length < existing.size / 2)
    throw new Error(`${name}: the map has ${rows.length} records but the layer has ${existing.size}. Nothing was changed; check the CTDOT data.`);
  const keys = new Set(rows.map(r => r.attributes.Project_Key));
  return {
    adds: rows.filter(r => !existing.has(r.attributes.Project_Key)),
    updates: rows.filter(r => existing.has(r.attributes.Project_Key)),
    deletes: [...existing].filter(([k]) => !keys.has(k)).map(([, id]) => id)
  };
}

async function readMap() {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    await page.route("http://map.test/**", async route => {
      const rel = decodeURIComponent(new URL(route.request().url()).pathname).slice(1) || "index.html";
      try { await route.fulfill({ body: await readFile(path.join(ROOT, rel)), contentType: { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" }[path.extname(rel)] || "text/plain" }); }
      catch { await route.fulfill({ status: 404 }); }
    });
    await page.goto("http://map.test/", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => { const s = document.getElementById("status"); return s.className === "err" || (state.records.length && s.style.display === "none"); }, null, { timeout: 180000 });
    const problem = await page.evaluate(() => document.getElementById("status").className === "err" ? document.getElementById("status").textContent
      : !state.fundingOK ? "CTDOT's funding layer didn't load" : !state.tipListsOK ? "The TIP lists didn't load" : null);
    if (problem) throw new Error(problem + ". Nothing was changed.");
    return await page.evaluate(rowsFromPage);
  } finally { await browser.close(); }
}

async function post(url, params) {
  const r = await fetch(url, { method: "POST", body: new URLSearchParams({ f: "json", ...params }) });
  const j = await r.json().catch(() => ({ error: { message: "HTTP " + r.status } }));
  if (j.error) throw new Error([j.error.message || j.error, ...(j.error.details || [])].join(" "));
  return j;
}

async function main() {
  const { ARCGIS_LAYER_URL, ARCGIS_CLIENT_ID, ARCGIS_CLIENT_SECRET, DRY_RUN } = process.env;
  const map = await readMap(), now = Date.now(), rows = {};
  for (const name of Object.keys(SCHEMA)) { rows[name] = finish(name, map[name], now); console.log(`${name}: ${rows[name].length} on the map`); }
  if (DRY_RUN === "true" || !ARCGIS_LAYER_URL || !ARCGIS_CLIENT_ID || !ARCGIS_CLIENT_SECRET) {
    for (const name in rows) rows[name].forEach(r => toEsri(r.geometry, 3857));
    return console.log("Check only: nothing was sent to ArcGIS Online.");
  }
  const service = ARCGIS_LAYER_URL.trim().replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9-]+\.arcgis\.com\/.+\/FeatureServer$/i.test(service)) throw new Error("ARCGIS_LAYER_URL must be an arcgis.com address ending in /FeatureServer");
  const { access_token: token } = await post("https://www.arcgis.com/sharing/rest/oauth2/token",
    { client_id: ARCGIS_CLIENT_ID, client_secret: ARCGIS_CLIENT_SECRET, grant_type: "client_credentials" });
  const info = await post(service, { token }), work = [];
  for (const name in rows) {      // read and check every layer before changing any
    const found = [...info.layers, ...info.tables].find(l => l.name.replace(/ /g, "_") === name);
    if (!found) throw new Error(`The feature layer has no layer or table named ${name}`);
    const url = `${service}/${found.id}`, layer = await post(url, { token });
    const old = await post(url + "/query", { token, where: "1=1", outFields: `${layer.objectIdField},Project_Key`, returnGeometry: "false", resultRecordCount: "2000" });
    if (old.exceededTransferLimit) throw new Error(`${name}: too many records to read in one request`);
    const existing = new Map(old.features.map(f => [f.attributes.Project_Key, f.attributes[layer.objectIdField]]));
    const wkid = layer.extent && layer.extent.spatialReference.wkid, p = plan(name, rows[name], existing);
    const send = (r, id) => ({ attributes: id ? { ...r.attributes, [layer.objectIdField]: id } : r.attributes, ...(r.geometry && { geometry: toEsri(r.geometry, wkid) }) });
    work.push({ name, url, p, adds: p.adds.map(r => send(r)), updates: p.updates.map(r => send(r, existing.get(r.attributes.Project_Key))) });
  }
  for (const { name, url, p, adds, updates } of work) {
    const res = await post(url + "/applyEdits", { token, adds: JSON.stringify(adds), updates: JSON.stringify(updates), deletes: p.deletes.join(","), rollbackOnFailure: "true" });
    const bad = [...(res.addResults || []), ...(res.updateResults || []), ...(res.deleteResults || [])].find(x => !x.success);
    if (bad) throw new Error(`${name}: ${bad.error ? bad.error.description : "an edit failed"}`);
    console.log(`${name}: ${adds.length} added, ${updates.length} updated, ${p.deletes.length} removed`);
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(e => { console.error("::error::" + e.message); process.exit(1); });
