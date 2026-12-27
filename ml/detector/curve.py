"""Teeth found against false marks at every score, so two detectors can be compared at equally many false marks.

Usage: curve.py read <checkpoint.pt> <out.json> [--live]     saves every mark on the validation and December 4 photos
       curve.py show <out.json> [<out.json> ...]
"""
import json, sys


def read(ckpt, out, live_mode):
    import torch
    from evaluate import detect, sets
    from net import ToothNet, load
    torch.set_num_threads(3)
    net = load(ckpt, ToothNet()).eval()
    if live_mode:
        from live import live
    rows = []
    for k, items in sets().items():
        if k.startswith('val_') or k == 'seen_owner_beach':
            for p, truth in items:
                rows.append([k, p.stem, truth, live(net, p, True) if live_mode else detect(net, p)])
    json.dump(rows, open(out, 'w'))


def show(path):
    from evaluate import iou
    rows = json.load(open(path))
    print(path, 'score, teeth of all, small teeth, on sand, false marks: tooth-free photos, photos with teeth, December 4', sep='\n')
    for at in [x / 100 for x in range(30, 86, 5)]:
        found = small = smalls = sand = teeth = 0
        false = {'val_negative': 0, 'teeth': 0, 'seen_owner_beach': 0}
        for k, _, truth, marks in rows:
            marks = [m for m in marks if m[4] >= at]
            for t in truth:
                hit = any(iou(m, t) >= 0.4 for m in marks)
                teeth += 1; found += hit; sand += hit and k == 'val_beach'
                if max(t[2], t[3]) < 0.1:
                    smalls += 1; small += hit
            false['teeth' if truth else k] += sum(all(iou(m, t) < 0.4 for t in truth) for m in marks)
        print(f"{at:.2f}  {found:3}/{teeth}  {small}/{smalls}  {sand}  {false['val_negative']:4} {false['teeth']:4} {false['seen_owner_beach']:4}")


if __name__ == '__main__':
    if sys.argv[1] == 'read':
        read(sys.argv[2], sys.argv[3], '--live' in sys.argv)
    else:
        for f in sys.argv[2:]:
            show(f)
