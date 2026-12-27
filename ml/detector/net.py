"""Small one-class detector: MobileNetV3-Large backbone (BSD, torchvision) with a stride-8 center and box head."""
import torch
from torch import nn
import torch.nn.functional as F
from torchvision.models import mobilenet_v3_large

STRIDE = 8


def _dw(ch):
    return nn.Sequential(nn.Conv2d(ch, ch, 5, padding=2, groups=ch, bias=False), nn.BatchNorm2d(ch), nn.ReLU(inplace=True),
                         nn.Conv2d(ch, ch, 1, bias=False), nn.BatchNorm2d(ch), nn.ReLU(inplace=True))


class ToothNet(nn.Module):
    def __init__(self, ch=80, pretrained=False):
        super().__init__()
        f = mobilenet_v3_large(weights='IMAGENET1K_V2' if pretrained else None).features
        self.s8, self.s16, self.s32 = f[:7], f[7:13], f[13:16]
        self.l8, self.l16, self.l32 = nn.Conv2d(40, ch, 1), nn.Conv2d(112, ch, 1), nn.Conv2d(160, ch, 1)
        self.m16, self.m8 = _dw(ch), _dw(ch)
        self.head = nn.Sequential(_dw(ch), _dw(ch))
        self.heat, self.box = nn.Conv2d(ch, 1, 1), nn.Conv2d(ch, 4, 1)
        nn.init.constant_(self.heat.bias, -4.0)
        nn.init.constant_(self.box.bias, 1.0)
        self.register_buffer('mean', torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1))
        self.register_buffer('std', torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1))

    def forward(self, x):
        """x: RGB in 0..1, sides divisible by 32. Returns heat logits and left/top/right/bottom distances in cells."""
        a = self.s8((x - self.mean) / self.std)
        b = self.s16(a)
        c = self.s32(b)
        p = self.m16(self.l16(b) + F.interpolate(self.l32(c), scale_factor=2.0, mode='nearest'))
        p = self.head(self.m8(self.l8(a) + F.interpolate(p, scale_factor=2.0, mode='nearest')))
        return self.heat(p), self.box(p).clamp(-3, 4.5).exp()


def decode(heat, box, score_min, limit=300):
    """One image: (N,5) of x1,y1,x2,y2,score in input pixels. Local maxima only."""
    h = heat.sigmoid()
    h = h * (F.max_pool2d(h[None], 3, 1, 1)[0] == h)
    s, i = h.flatten().topk(min(limit, h.numel()))
    i = i[s >= score_min]
    s = s[s >= score_min]
    w = heat.shape[-1]
    cx, cy = (i % w + 0.5) * STRIDE, (i // w + 0.5) * STRIDE
    l, t, r, b = box.reshape(4, -1)[:, i] * STRIDE
    return torch.stack([cx - l, cy - t, cx + r, cy + b, s], 1)
