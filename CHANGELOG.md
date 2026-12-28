# Changelog

What changed, and what it means for people using or running the Transportation Projects map.

## 2026-12-28: GIS feature layer

| Change | What users may notice | What it means for staff |
| --- | --- | --- |
| A weekly job can copy the map's projects to a feature layer in SECOG's ArcGIS Online | Nothing on the map. Once set up, GIS users can add the layer to their own apps | It does nothing until the one-time setup in `GIS-LAYER.md` is done |

## 2026-12-28: Security headers, map libraries and CSV export

| Change | What users may notice | What it means for staff |
| --- | --- | --- |
| Town names from the state's map layer are always shown as plain text in map labels | Nothing | None |
| Leaflet 1.9.4 (map) and Turf 7.1.0 (geometry) are served from this site, not public CDNs | Nothing: same versions | Update the files in `vendor/` for future releases |
| The page runs only its own scripts | Nothing | Adding an outside script needs its site added in `_headers` |
| Only secogct.gov sites can show the map in a frame | Embedded elsewhere, it goes blank. Links still work | Add allowed sites to `frame-ancestors` in `_headers` |
| Browsers always use the secure address (HTTPS) for a year after a visit | Nothing | Cloudflare manages the certificate |
| Camera, microphone and location are blocked | Nothing: the app doesn't use them | A feature that needs one must change `_headers` |
| CSV cells that start like a formula (`=`, `+`, `-`, `@`) get a leading `'`. Numbers and a lone `-` are left alone | Rarely, a `'` before a value in an exported file | None |
| `data/README.md` is no longer published on the site | Nothing | It is still in the repository. The monthly TIP list update works as before |

Cloudflare settings are now in `wrangler.jsonc`, as for the other SECOG sites, so pull requests get a working preview site.

**To undo:** revert the merge on GitHub.
