"""Packs the parts of MakeHuman's CC0 base mesh that the forge needs into one small file.

    git clone --depth 1 https://github.com/makehumancommunity/makehuman
    python3 tools/forge/import/human.py makehuman/makehuman/data tools/forge/assets/human.bin.gz

Only needed again if you want other body shapes; the packed file is already in the repository.
"""
import glob, gzip, json, os, struct, sys
import numpy as np

data, out = sys.argv[1:3]
verts, uvs, faces, group = [], [], [], ''
for line in open(f'{data}/3dobjs/base.obj'):
    p = line.split()
    if not p: continue
    if p[0] == 'v': verts.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': uvs.append([float(x) for x in p[1:3]])
    elif p[0] == 'g': group = p[1]
    elif p[0] == 'f' and group == 'body': faces.append([tuple(int(y) - 1 for y in x.split('/')[:2]) for x in p[1:]])
verts = np.array(verts, np.float32) * 0.1  # decimetres to metres
key, src, uv, quads = {}, [], [], []
for f in faces:
    q = []
    for v, t in f:
        if (v, t) not in key: key[(v, t)] = len(src); src.append(v); uv.append(uvs[t])
        q.append(key[(v, t)])
    quads.append(q if len(q) == 4 else q + q[-1:])

rig = json.load(open(f'{data}/rigs/default.mhskel')); weights = json.load(open(f'{data}/rigs/default_weights.mhw'))['weights']
bones = [b for b in rig['bones'] if b in weights]
W = np.zeros((len(verts), len(bones)), np.float32)
for i, b in enumerate(bones):
    for v, w in weights[b]: W[v, i] = w
top = np.argsort(-W, axis=1)[:, :6]; tw = np.take_along_axis(W, top, 1); s = tw.sum(1, keepdims=True); tw = np.where(s > 0, tw / np.where(s > 0, s, 1), 0)

T = f'{data}/targets'; names = []
for r in ('asian', 'african', 'caucasian'):
    for g in ('male', 'female'): names += [f'macrodetails/{r}-{g}-young', f'macrodetails/{r}-{g}-old']
for g in ('male', 'female'):
    for a in ('young', 'old'):
        for m in ('average', 'max'):
            for w in ('average', 'max', 'min'): names.append(f'macrodetails/universal-{g}-{a}-{m}muscle-{w}weight')
    names.append(f'macrodetails/proportions/{g}-young-maxmuscle-averageweight-idealproportions')
names += ['breast/female-young-averagemuscle-averageweight-averagecup-averagefirmness', 'breast/female-young-maxmuscle-averageweight-averagecup-averagefirmness']
for d in ('head', 'nose', 'cheek', 'chin', 'ears', 'forehead', 'eyes', 'mouth', 'eyebrows', 'neck', 'stomach', 'torso', 'armslegs'):
    names += [f'{d}/{os.path.basename(p)[:-7]}' for p in sorted(glob.glob(f'{T}/{d}/*.target'))]
blobs, meta = [], {}
def put(a):
    a = np.ascontiguousarray(a); off = sum(len(b) for b in blobs); raw = a.tobytes(); blobs.append(raw + b'\0' * (-len(raw) % 4)); return [off, int(a.size)]
targets = {}
for n in names:
    path = f'{T}/{n}.target'
    if not os.path.exists(path): print('missing', n); continue
    rows = [l.split() for l in open(path) if l.strip() and l[0] != '#']
    if not rows: continue
    idx = np.array([int(r[0]) for r in rows], np.uint16); d = np.array([[float(x) for x in r[1:4]] for r in rows]) * 0.1
    keep = np.abs(d).max(1) > 2e-5; idx, d = idx[keep], d[keep]
    if len(idx): targets[n] = {'i': put(idx), 'd': put(np.round(d * 50000).astype(np.int16))}  # steps of 0.02 mm
head = {
    'vertices': put(verts), 'source': put(np.array(src, np.uint16)), 'uv': put(np.array(uv, np.float32)), 'quads': put(np.array(quads, np.uint16)),
    'bones': bones, 'weightBone': put(top.astype(np.uint8)), 'weight': put(tw.astype(np.float32)), 'targets': targets,
    'joints': {j: v for j, v in rig['joints'].items()}, 'rig': {b: [r['head'], r['tail']] for b, r in rig['bones'].items()},
}
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
raw = struct.pack('<I', len(h)) + h + b''.join(blobs)
with open(out, 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
print(len(src), 'vertices', len(quads), 'quads', len(targets), 'shapes', os.path.getsize(out) / 1e6, 'MB')
