"""Export a checkpoint to ONNX for the app and check it against PyTorch.

Usage (needs onnx and onnxruntime): python ml/detector/export.py <checkpoint.pt> assets/model/tooth-detector.onnx
"""
import sys, time
import numpy as np
import onnx
import onnxruntime as ort
import torch
from net import ToothNet

net = ToothNet(); net.load_state_dict(torch.load(sys.argv[1], map_location='cpu')); net.eval()
x = torch.rand(1, 3, 320, 320)
# Opset 17 and IR 8 are read by the ONNX Runtime versions used on phones and web.
torch.onnx.export(net, x, sys.argv[2], input_names=['image'], output_names=['heat', 'box'], opset_version=17, dynamo=False)
m = onnx.load(sys.argv[2]); m.ir_version = 8; onnx.checker.check_model(m); onnx.save(m, sys.argv[2])
s = ort.InferenceSession(sys.argv[2], providers=['CPUExecutionProvider'])
with torch.inference_mode():
    want = net(x)
got = s.run(None, {'image': x.numpy()})
print('largest difference from PyTorch', max(float(np.abs(g - w.numpy()).max()) for g, w in zip(got, want)))
t = time.time()
for _ in range(10):
    s.run(None, {'image': x.numpy()})
import os
print(f'{(time.time() - t) * 100:.0f} ms per 320 px read on this computer, {os.path.getsize(sys.argv[2]) / 1e6:.1f} MB')
