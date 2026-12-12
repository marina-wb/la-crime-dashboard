"""Build public/data/lapd-areas.geojson, the outlines of the 21 LAPD areas used by the map.

Source: LAPD division boundaries as published on GitHub by maptimeLA
(https://github.com/maptimeLA/lapd_divisions, data/lapd-divisions.geojson), originally from the
City of Los Angeles. The source's numeric "external_id" is LAPD's area code, the same number as the
"area" column of the crime data, so the map joins on it instead of on names.

Checked against the 2020-2023 crime coordinates: 98% of geolocated crimes fall inside the polygon
of the area LAPD assigned them to (rounded block-level coordinates explain most of the rest).

The script simplifies the outlines (~50 m tolerance), rounds coordinates to 4 decimals and orients
rings clockwise, as d3-geo expects. Result: ~33 KB instead of 144 KB.

Usage (needs shapely):
    python scripts/build_area_shapes.py path/to/lapd-divisions.geojson
"""
import json
import sys
from pathlib import Path

from shapely import set_precision
from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.geometry.polygon import orient

OUT = Path(__file__).resolve().parent.parent / "public" / "data" / "lapd-areas.geojson"


def clockwise(geom):
    # d3-geo treats counter-clockwise exterior rings as "everything except this shape".
    polys = geom.geoms if isinstance(geom, MultiPolygon) else [geom]
    fixed = [orient(p, sign=-1.0) for p in polys]
    return MultiPolygon(fixed) if len(fixed) > 1 else fixed[0]


def build(src: str) -> dict:
    features = []
    for f in sorted(json.load(open(src))["features"], key=lambda f: int(f["properties"]["external_id"])):
        geom = set_precision(shape(f["geometry"]).simplify(0.0004, preserve_topology=True), 0.0001)
        p = f["properties"]
        features.append({
            "type": "Feature",
            "properties": {"area_id": int(p["external_id"]), "name": p["name"],
                           "sq_mi": round(p["metadata"]["square_mil"], 2)},
            "geometry": mapping(clockwise(geom)),
        })
    return {"type": "FeatureCollection", "features": features}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    OUT.write_text(json.dumps(build(sys.argv[1]), separators=(",", ":")))
    print(f"Wrote {OUT} ({OUT.stat().st_size / 1024:.0f} KB)")
