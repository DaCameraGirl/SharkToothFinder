"""Train ToothNet on CPU at low priority. Usage: train.py <run-name> <steps> [--from checkpoint] [--lr 1e-3] [--batch 16]
Run the same command again to go on after an interruption."""
import argparse, concurrent.futures as cf, ctypes, math, os, sys, time
import cv2
import numpy as np
import torch
import torch.nn.functional as F
from net import STRIDE, ToothNet, load
from synth import CACHE, Synth

ap = argparse.ArgumentParser()
ap.add_argument('name'); ap.add_argument('steps', type=int)
ap.add_argument('--start', default=''); ap.add_argument('--lr', type=float, default=1.2e-3); ap.add_argument('--batch', type=int, default=16)
ap.add_argument('--seed', type=int, default=0)
a = ap.parse_args()
if os.name == 'nt':  # stay out of the way of everything else on this computer
    ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x00004000)
cv2.setNumThreads(1)
torch.set_num_threads(3)
torch.manual_seed(a.seed)
data = Synth()
G = data.size // STRIDE
net = ToothNet(pretrained=not a.start)
if a.start:
    load(a.start, net)
net.s4.requires_grad_(False)  # finds plain edges, already trained, and holds the most memory per step
ema = {k: v.clone() for k, v in net.state_dict().items()}
back = [p for n, p in net.named_parameters() if n.startswith(('s8', 's16', 's32'))]
new = [p for n, p in net.named_parameters() if not n.startswith(('s4', 's8', 's16', 's32'))]
opt = torch.optim.AdamW([{'params': back, 'lr': a.lr * 0.3}, {'params': new, 'lr': a.lr}], weight_decay=0.02)
sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda i: min(1, (i + 1) / 60) * (0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * i / a.steps))))


def targets(boxes):
    heat, reg, wt = np.zeros((G, G), np.float32), np.zeros((4, G, G), np.float32), np.zeros((G, G), np.float32)
    yy, xx = np.mgrid[:G, :G] + 0.5
    for x1, y1, x2, y2 in boxes / STRIDE:
        cx, cy, w, h = (x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1
        g = np.exp(-(((xx - cx) / max(0.55, w * 0.16)) ** 2 + ((yy - cy) / max(0.55, h * 0.16)) ** 2) / 2)
        g[min(G - 1, int(cy)), min(G - 1, int(cx))] = 1
        m = (g > heat) & (g > 0.35)
        reg[:, m] = np.stack([xx - x1, yy - y1, x2 - xx, y2 - yy])[:, m].clip(0.05)
        wt[m] = g[m]
        heat = np.maximum(heat, g)
    return heat, reg, wt


def batch(i):
    out = [data.sample(a.seed * 10_000_019 + i * a.batch + j) for j in range(a.batch)]
    t = [targets(b) for _, b in out]
    return (torch.from_numpy(np.stack([o[0] for o in out])).permute(0, 3, 1, 2).float() / 255, *(torch.from_numpy(np.stack(v)).float() for v in zip(*t)))


def loss_fn(heat, box, th, tb, tw):
    p = heat[:, 0].sigmoid().clamp(1e-4, 1 - 1e-4)
    pos = th >= 0.999
    n = pos.sum().clamp(min=1)
    cls = -(torch.where(pos, (1 - p) ** 2 * p.log(), (1 - th) ** 4 * p ** 2 * (1 - p).log())).sum() / n
    l, t, r, b = box.unbind(1)
    L, T, R, B = tb.unbind(1)
    iw, ih = torch.min(l, L) + torch.min(r, R), torch.min(t, T) + torch.min(b, B)
    inter, u = iw * ih, (l + r) * (t + b) + (L + R) * (T + B)
    enc = (torch.max(l, L) + torch.max(r, R)) * (torch.max(t, T) + torch.max(b, B))
    u = u - inter
    giou = inter / u - (enc - u) / enc
    return cls, ((1 - giou) * tw).sum() / tw.sum().clamp(min=1)


out = CACHE / 'runs'
out.mkdir(exist_ok=True)
state, first = out / f'{a.name}.state', 0
if state.exists():
    s = torch.load(state, map_location='cpu')
    assert s['args'] == vars(a), 'This run was started with other settings'
    first, ema = s['step'], s['ema']
    net.load_state_dict(s['net']); opt.load_state_dict(s['opt']); sched.load_state_dict(s['sched'])
    del s
    print('continuing from step', first, flush=True)
t0, log = time.time(), []
with cf.ThreadPoolExecutor(1) as ex:
    queue = [ex.submit(batch, i) for i in range(first, first + 2)]
    net.train(); net.s4.eval()
    for i in range(first, a.steps):
        x, th, tb, tw = queue.pop(0).result()
        queue.append(ex.submit(batch, i + 2))
        opt.zero_grad(set_to_none=True)
        c = g = 0
        for h in torch.arange(len(x)).chunk(2):  # half a batch at a time needs half the memory
            c1, g1 = loss_fn(*net(x[h]), th[h], tb[h], tw[h])
            ((c1 + 1.5 * g1) / 2).backward()
            c, g = c + c1.detach() / 2, g + g1.detach() / 2
        torch.nn.utils.clip_grad_norm_(net.parameters(), 10)
        opt.step(); sched.step()
        d = min(0.995, (i + 1) / (i + 20))
        for k, v in net.state_dict().items():
            ema[k] = v.clone() if not v.is_floating_point() else ema[k].mul_(d).add_(v, alpha=1 - d)
        log.append((c.item(), g.item()))
        if i % 25 == 24:
            m = np.mean(log[-25:], 0)
            print(f'{i + 1}/{a.steps} center {m[0]:.3f} box {m[1]:.3f} {(time.time() - t0) / (i + 1 - first):.2f}s per step', flush=True)
        if i % 50 == 49 or i == a.steps - 1:
            torch.save(ema, out / f'{a.name}.pt')
            torch.save({'args': vars(a), 'step': i + 1, 'ema': ema, 'net': net.state_dict(), 'opt': opt.state_dict(), 'sched': sched.state_dict()}, out / 'part.tmp')
            os.replace(out / 'part.tmp', state)  # a stop while saving never damages the last good copy
