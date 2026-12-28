# Transportation projects as a GIS feature layer

A weekly job copies the projects on the map to a hosted feature layer in SECOG's ArcGIS Online, so people can use them in ArcGIS Pro,
ArcGIS Online, Field Maps or QGIS. It reads the records from the map page itself, so the layer follows the same town, TIP and funding rules.

| Layer | Contents |
|---|---|
| `Capital_Projects` | CTDOT capital projects in the region, with TIP status, TIP cost and funding by level |
| `LOTCIP_Projects` | LOTCIP projects (approximate areas) |
| `Resurfacing_Projects` | Maintenance Resurfacing Program segments |
| `TIP_Items_Not_Mapped` | Table of TIP line items with no mapped CTDOT project |

`Project_Key` stays the same from run to run. `Updated` is when the job last ran. Funds cover PE, ROW and construction, FY2008–2025 budget data.
Staff names and email addresses are left out.

## One-time setup

1. **Starter file:** `pip install fiona && python scripts/make-starter.py Transportation_Projects.gdb.zip`
2. **ArcGIS Online > Content > New item:** upload the file as a file geodatabase and add it as a hosted feature layer, named
   `Transportation Projects (source)`. Keep it private. On its **Settings** page turn on editing: add, update and delete.
3. **Public view:** on the source layer's page choose **Create view layer**, include all three layers and the table, and name it
   `SECOG Transportation Projects`. Leave editing off and share it with everyone. **This is the address to give people.**
   Add the credits and caution below to its description.
4. **Sign-in for the job:** **New item > Developer credentials > OAuth 2.0 credentials** for app authentication. Grant access only to the source layer,
   with no other privileges. This needs a role with *Assign privileges to OAuth 2.0 applications*.
5. **GitHub > Settings > Secrets and variables > Actions:** add secrets `ARCGIS_CLIENT_ID` and `ARCGIS_CLIENT_SECRET`, and a variable
   `ARCGIS_LAYER_URL` with the **source** layer's address, ending in `/FeatureServer`.
6. **Actions > Update GIS layer > Run workflow.** The first run replaces the placeholder records.

**Credits and caution for the description:** Sources: CTDOT capital, LOTCIP, resurfacing and project funding layers; SECOG TIP lists.
Project areas are approximate. CTDOT advises caution with uses of its funding data beyond its own funding map. Not for engineering or legal use.

## When it runs

Mondays, whenever the TIP lists or the map change on `main`, and on demand. It changes nothing if CTDOT's data, the funding layer or the TIP lists
don't load, or if a layer would lose more than half its records. A failed run shows in the Actions tab, and GitHub emails whoever last changed the schedule.
GitHub pauses scheduled jobs after 60 days with no commits; the monthly TIP update prevents that.

To change fields, edit `scripts/gis-schema.json` and `rowsFromPage` in `scripts/publish-gis.mjs`, and add the same field to the source layer first.
