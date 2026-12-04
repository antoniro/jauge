"""Reads the roads out of an OpenStreetMap extract, for scripts/roads/build.mjs.

Usage: python -I read_osm.py <in.osm.pbf> <out dir>

Writes, in <out dir>:
  ways.jsonl       one line per road: [number of nodes, {the tags the car rules read}]
  way_nodes.bin    every road's node ids, one after the other (int64, little-endian)
  way_coords.bin   their positions, lat then lon in 1e-5 degrees (int32 pairs, little-endian)
  nodes.jsonl      the nodes that can stop a car or slow it (barriers, traffic lights): [id, {tags}]
  meta.json        when the extract dates from, and how much was read

Only reading happens here: which roads a car may use, and how fast, is decided in profile.mjs, where it is tested.
"""
import json
import sys
import time
from array import array

import osmium

src, out = sys.argv[1], sys.argv[2]

# Every road a car could use (profile.mjs decides for each one); footways, paths, tracks and the like are left out here.
CAR_HIGHWAYS = {
    'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link',
    'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service',
}
# Every tag profile.mjs reads, the ones for one direction (`:forward`, `:backward`) too (profile.test.mjs checks it).
WAY_KEYS = (
    'highway', 'junction', 'oneway', 'oneway:vehicle', 'oneway:motor_vehicle', 'oneway:motorcar',
    'maxspeed', 'maxspeed:forward', 'maxspeed:backward', 'maxspeed:advisory', 'maxspeed:advisory:forward',
    'maxspeed:advisory:backward', 'source:maxspeed', 'source:maxspeed:forward', 'source:maxspeed:backward',
    'maxspeed:type', 'maxspeed:type:forward', 'maxspeed:type:backward',
    'access', 'access:forward', 'access:backward', 'vehicle', 'vehicle:forward', 'vehicle:backward',
    'motor_vehicle', 'motor_vehicle:forward', 'motor_vehicle:backward', 'motorcar', 'motorcar:forward',
    'motorcar:backward', 'service', 'surface', 'tracktype', 'smoothness', 'width', 'lanes', 'area', 'side_road',
    'impassable', 'status', 'construction', 'proposed', 'route',
)
NODE_KEYS = ('barrier', 'access', 'vehicle', 'motor_vehicle', 'motorcar', 'bollard', 'kerb', 'highway')

reader = osmium.io.Reader(src, osmium.osm.osm_entity_bits.NOTHING)
stamp = reader.header().get('osmosis_replication_timestamp') or reader.header().get('timestamp')
reader.close()

t0 = time.time()
node_ids = array('q')
coords = array('i')
nways = 0
nnodes = 0
with open(f'{out}/ways.jsonl', 'w') as ways, open(f'{out}/nodes.jsonl', 'w') as nodes:
    processor = (
        osmium.FileProcessor(src)
        .with_locations('flex_mem')
        .with_filter(osmium.filter.KeyFilter('highway', 'barrier'))
    )
    for obj in processor:
        if obj.is_node():
            tags = obj.tags
            if 'barrier' in tags or tags.get('highway') == 'traffic_signals':
                nodes.write(json.dumps([obj.id, {k: tags[k] for k in NODE_KEYS if k in tags}]) + '\n')
                nnodes += 1
        elif obj.is_way():
            tags = obj.tags
            if tags.get('highway') not in CAR_HIGHWAYS or len(obj.nodes) < 2:
                continue
            refs = []
            for n in obj.nodes:
                if not n.location.valid():
                    break
                refs.append(n)
            else:
                for n in refs:
                    node_ids.append(n.ref)
                    coords.append(round(n.location.lat * 1e5))
                    coords.append(round(n.location.lon * 1e5))
                ways.write(json.dumps([len(refs), {k: tags[k] for k in WAY_KEYS if k in tags}]) + '\n')
                nways += 1

with open(f'{out}/way_nodes.bin', 'wb') as f:
    node_ids.tofile(f)
with open(f'{out}/way_coords.bin', 'wb') as f:
    coords.tofile(f)
meta = {'timestamp': stamp, 'ways': nways, 'wayNodes': len(node_ids), 'nodes': nnodes, 'seconds': round(time.time() - t0)}
with open(f'{out}/meta.json', 'w') as f:
    json.dump(meta, f)
print(json.dumps(meta))
