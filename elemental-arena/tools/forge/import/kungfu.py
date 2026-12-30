"""Converts the captured martial-arts motions in the KungFuAthleteBot repository (MIT) into a small file for the forge.

    python3 tools/forge/import/kungfu.py path/to/KungFuAthleteBot tools/forge/assets/kungfu.json.gz

The source files are PyTorch archives. They are read with a restricted unpickler that can only build arrays.
"""
import glob, gzip, json, os, pickle, sys, zipfile
from collections import OrderedDict
import numpy as np

TYPES = {'FloatStorage': np.float32, 'DoubleStorage': np.float64, 'LongStorage': np.int64, 'IntStorage': np.int32, 'BoolStorage': np.bool_}
class Storage:
    def __init__(self, n): self.n = n
def rebuild(st, off, size, stride, *_):
    return np.lib.stride_tricks.as_strided(st[off:], size, [x * st.itemsize for x in stride]).copy()
class Reader(pickle.Unpickler):
    def __init__(self, f, z, p): super().__init__(f); self.z, self.p = z, p
    def find_class(self, m, n):
        if m == 'torch' and n in TYPES: return Storage(n)
        if (m, n) == ('torch._utils', '_rebuild_tensor_v2'): return rebuild
        if (m, n) == ('collections', 'OrderedDict'): return OrderedDict
        raise pickle.UnpicklingError(f'refused {m}.{n}')
    def persistent_load(self, pid): return np.frombuffer(self.z.read(f'{self.p}/data/{pid[2]}'), TYPES[pid[1].n])
def load(path):
    z = zipfile.ZipFile(path); d = next(n for n in z.namelist() if n.endswith('data.pkl')); return Reader(z.open(d), z, d.rsplit('/', 1)[0]).load()

def quat(a):
    t = np.linalg.norm(a, axis=-1, keepdims=True); k = np.where(t > 1e-8, np.sin(t / 2) / np.maximum(t, 1e-8), 0.5); return np.concatenate([a * k, np.cos(t / 2)], -1)
def mul(p, q):
    x1, y1, z1, w1 = np.moveaxis(p, -1, 0); x2, y2, z2, w2 = np.moveaxis(q, -1, 0)
    return np.stack([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2], -1)
PARENT = [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19]
OURS = {'Hips': 0, 'Spine': 3, 'Spine1': 6, 'Spine2': 9, 'Neck': 12, 'Head': 15, 'LeftShoulder': 13, 'LeftArm': 16, 'LeftForeArm': 18, 'LeftHand': 20, 'RightShoulder': 14, 'RightArm': 17, 'RightForeArm': 19, 'RightHand': 21,
        'LeftUpLeg': 1, 'LeftLeg': 4, 'LeftFoot': 7, 'LeftToeBase': 10, 'RightUpLeg': 2, 'RightLeg': 5, 'RightFoot': 8, 'RightToeBase': 11}

out = {}
for f in sorted(glob.glob(f'{sys.argv[1]}/retarget/demo/gvhmr/**/*.pt', recursive=True)):
    g = load(f)['smpl_params_global']; n = len(g['transl']); local = quat(np.concatenate([g['global_orient'][:, None], g['body_pose'].reshape(n, 21, 3)], 1).astype(np.float64)); world = local.copy()
    for j in range(1, 22): world[:, j] = mul(world[:, PARENT[j]], local[:, j])
    # Light smoothing removes the jitter of video capture without softening the strikes.
    for i in range(1, n): flip = (world[i] * world[i - 1]).sum(-1) < 0; world[i][flip] *= -1
    w = np.array([1, 4, 6, 4, 1]) / 16; pad = np.pad(world, ((2, 2), (0, 0), (0, 0)), mode='edge'); world = sum(w[k] * pad[k:k + n] for k in range(5)); world /= np.linalg.norm(world, axis=-1, keepdims=True)
    out[os.path.basename(f)[:-3]] = {'fps': 30, 'frames': n, 'world': {b: np.round(world[:, j], 4).reshape(-1).tolist() for b, j in OURS.items()}}
with open(sys.argv[2], 'wb') as h: h.write(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0))
print({k: v['frames'] for k, v in out.items()}, os.path.getsize(sys.argv[2]) / 1e6, 'MB')
