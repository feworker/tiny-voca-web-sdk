"""Export a trusted format-4 tiny-voca checkpoint to an intermediate FP32 payload.

Development only: requires torch/numpy and the training repository on PYTHONPATH.
Run export-f3.mjs afterwards to assemble the GGUF with the pinned SDK dictionary.
"""
import argparse
import json
from pathlib import Path
import numpy as np
import torch

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--checkpoint', type=Path, required=True)
p.add_argument('--output', type=Path, required=True)
a = p.parse_args()
s = torch.load(a.checkpoint, map_location='cpu', weights_only=True)
if s.get('format_version') != 4 or s['config']['speakers'] != ('F3',):
    raise ValueError('Expected format-4, F3-only inference checkpoint')
a.output.mkdir(parents=True, exist_ok=False)
tensors=[]
with (a.output/'weights.bin').open('wb') as stream:
    offset=0
    for name,value in s['model'].items():
        if not value.is_floating_point():
            continue  # runtime buffers are reconstructed by the JS engine
        data=value.detach().numpy().astype('<f4')
        if not np.isfinite(data).all():
            raise ValueError('non-finite tensor: '+name)
        stream.write(data.tobytes())
        tensors.append({'name':'model/'+name,'shape':list(data.shape),'offset':offset,'bytes':data.nbytes})
        offset+=data.nbytes
(a.output/'manifest.json').write_text(json.dumps({'config':s['config'],'step':s['step'],
    'frontend':s['frontend'],'tensors':tensors},indent=2)+'\n')
