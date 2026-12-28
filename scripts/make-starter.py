"""Makes the starter file for a new ArcGIS Online layer: each layer in gis-schema.json with one placeholder record.
   pip install fiona && python scripts/make-starter.py out.gdb.zip"""
import datetime, json, os, shutil, sys, tempfile
import fiona

schema = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "gis-schema.json")))
x, y = -8024000, 5087000   # Norwich, Web Mercator
SHAPES = {"MultiPolygon": {"type": "MultiPolygon", "coordinates": [[[(x, y), (x, y + 10), (x + 10, y + 10), (x + 10, y), (x, y)]]]},
          "MultiLineString": {"type": "MultiLineString", "coordinates": [[(x, y), (x + 10, y + 10)]]}, "None": None}
with tempfile.TemporaryDirectory() as tmp:
    gdb = os.path.join(tmp, "Transportation_Projects.gdb")
    for name, d in schema.items():
        with fiona.open(gdb, "w", driver="OpenFileGDB", layer=name, crs="EPSG:3857" if d["geometry"] != "None" else None,
                        schema={"geometry": d["geometry"], "properties": d["fields"]}, allow_unsupported_drivers=True) as out:
            sample = {k: "placeholder" if t.startswith("str") else datetime.datetime(2027, 1, 1) if t == "datetime" else 0 for k, t in d["fields"].items()}
            out.write({"type": "Feature", "geometry": SHAPES[d["geometry"]], "properties": sample})
    shutil.make_archive(sys.argv[1].removesuffix(".zip"), "zip", tmp)
