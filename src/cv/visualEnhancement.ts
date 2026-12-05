import { EnhancementSettings, ImageFrame } from '@/types/domain';

export const ENHANCEMENT_PRESETS: Record<
  EnhancementSettings['preset'],
  EnhancementSettings
> = {
  bright_sun: {
    adaptiveContrast: 0.65,
    glareReduction: 0.85,
    edgeBoost: 0.45,
    colorSeparation: 0.55,
    exposureBias: -0.25,
    preset: 'bright_sun',
  },
  wet_surf: {
    adaptiveContrast: 0.55,
    glareReduction: 0.9,
    edgeBoost: 0.6,
    colorSeparation: 0.7,
    exposureBias: -0.1,
    preset: 'wet_surf',
  },
  overcast: {
    adaptiveContrast: 0.75,
    glareReduction: 0.3,
    edgeBoost: 0.55,
    colorSeparation: 0.65,
    exposureBias: 0.15,
    preset: 'overcast',
  },
  shell_bed: {
    adaptiveContrast: 0.8,
    glareReduction: 0.5,
    edgeBoost: 0.75,
    colorSeparation: 0.85,
    exposureBias: 0.0,
    preset: 'shell_bed',
  },
};

export interface EnhancedFrameOutput {
  enhanced: ImageFrame;
  luminance: Float32Array;
  edgeMap: Float32Array;
  glareMask: Uint8Array;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/**
 * Applies real-time coastal visual enhancement to an RGBA pixel frame:
 * 1. Digital exposure bias
 * 2. Specular glare suppression (high-luminance, low-saturation highlight roll-off)
 * 3. Tile-based adaptive contrast stretch (CLAHE-style local normalization)
 * 4. Enamel-vs-sand color separation
 * 5. Sobel 3x3 edge energy extraction & optional edge sharpening
 */
export function enhanceFrame(
  frame: ImageFrame,
  settings: EnhancementSettings
): EnhancedFrameOutput {
  const { width, height, data } = frame;
  const pixelCount = width * height;
  const outData = new Uint8ClampedArray(data.length);
  const luminance = new Float32Array(pixelCount);
  const glareMask = new Uint8Array(pixelCount);

  const exposureGain = Math.pow(2, Math.max(-1, Math.min(1, settings.exposureBias)));

  // Pass 1: Exposure + Glare detection/suppression + Luminance extraction
  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const rawR = data[idx] ?? 0;
    const rawG = data[idx + 1] ?? 0;
    const rawB = data[idx + 2] ?? 0;
    const rawMax = Math.max(rawR, rawG, rawB);
    const rawMin = Math.min(rawR, rawG, rawB);
    const rawLuma = 0.299 * rawR + 0.587 * rawG + 0.114 * rawB;
    const rawSat = rawMax > 1e-3 ? (rawMax - rawMin) / rawMax : 0;

    let r = rawR * exposureGain;
    let g = rawG * exposureGain;
    let b = rawB * exposureGain;
    const a = data[idx + 3] ?? 255;

    // Specular glare: very bright & desaturated highlight in raw sensor frame
    if (rawLuma > 218 && rawSat < 0.2 && settings.glareReduction > 0) {
      glareMask[i] = 1;
      const excess = (rawLuma - 218) / 37;
      const compress = 1 - settings.glareReduction * 0.42 * Math.min(1.5, excess);
      r *= compress;
      g *= compress;
      b *= compress;
    }

    const adjLuma = 0.299 * r + 0.587 * g + 0.114 * b;
    luminance[i] = adjLuma;
    outData[idx] = clampByte(r);
    outData[idx + 1] = clampByte(g);
    outData[idx + 2] = clampByte(b);
    outData[idx + 3] = a;
  }

  // Pass 2: Tile-based adaptive local contrast (4x4 grid)
  if (settings.adaptiveContrast > 0.01 && width >= 8 && height >= 8) {
    const gridX = 4;
    const gridY = 4;
    const tileW = Math.max(2, Math.floor(width / gridX));
    const tileH = Math.max(2, Math.floor(height / gridY));
    const tileMin = new Float32Array(gridX * gridY);
    const tileMax = new Float32Array(gridX * gridY);

    for (let ty = 0; ty < gridY; ty++) {
      for (let tx = 0; tx < gridX; tx++) {
        let minL = 255;
        let maxL = 0;
        const y0 = ty * tileH;
        const y1 = ty === gridY - 1 ? height : y0 + tileH;
        const x0 = tx * tileW;
        const x1 = tx === gridX - 1 ? width : x0 + tileW;

        for (let y = y0; y < y1; y++) {
          const rowOff = y * width;
          for (let x = x0; x < x1; x++) {
            const l = luminance[rowOff + x] ?? 0;
            if (l < minL) minL = l;
            if (l > maxL) maxL = l;
          }
        }
        const tIdx = ty * gridX + tx;
        tileMin[tIdx] = minL;
        tileMax[tIdx] = maxL;
      }
    }

    const strength = settings.adaptiveContrast;
    for (let y = 0; y < height; y++) {
      const ty = Math.min(gridY - 1, Math.floor(y / tileH));
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        const tx = Math.min(gridX - 1, Math.floor(x / tileW));
        const tIdx = ty * gridX + tx;
        const minL = tileMin[tIdx] ?? 0;
        const maxL = tileMax[tIdx] ?? 255;
        const pIdx = rowOff + x;
        const l = luminance[pIdx] ?? 0;
        // Contrast-limited local stretch: only apply full stretch when tile has real foreground/background range
        const rawRange = maxL - minL;
        const midL = (minL + maxL) * 0.5;
        const gain = rawRange > 40 ? Math.min(1.65, 220 / Math.max(85, rawRange)) : 1.0;
        const stretched = Math.max(0, Math.min(255, midL + (l - midL) * gain));
        const newL = l * (1 - strength) + stretched * strength;
        const ratio = l > 1 ? newL / l : 1;

        const idx = pIdx * 4;
        outData[idx] = clampByte((outData[idx] ?? 0) * ratio);
        outData[idx + 1] = clampByte((outData[idx + 1] ?? 0) * ratio);
        outData[idx + 2] = clampByte((outData[idx + 2] ?? 0) * ratio);
        luminance[pIdx] = newL;
      }
    }
  }

  // Pass 3: Enameloid-vs-sand color separation
  if (settings.colorSeparation > 0.01) {
    const sep = settings.colorSeparation;
    for (let i = 0; i < pixelCount; i++) {
      const idx = i * 4;
      const r = outData[idx] ?? 0;
      const g = outData[idx + 1] ?? 0;
      const b = outData[idx + 2] ?? 0;
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      // Dark phosphate / charcoal / warm amber enamel separation from bright neutral quartz sand
      const warmth = (r - b) / 255;
      if (l < 115) {
        // Deepen dark enameloid contrast
        const darken = 1 - sep * 0.18;
        outData[idx] = clampByte(r * darken);
        outData[idx + 1] = clampByte(g * darken);
        outData[idx + 2] = clampByte(b * darken);
      } else if (warmth > 0.08 && l < 175) {
        // Boost fossil amber/ochre enamel contrast
        outData[idx] = clampByte(r * (1 + sep * 0.08));
        outData[idx + 2] = clampByte(b * (1 - sep * 0.1));
      }
    }
  }

  // Pass 4: Sobel 3x3 edge magnitude map + edge boost
  const edgeMap = new Float32Array(pixelCount);
  for (let y = 1; y < height - 1; y++) {
    const rowPrev = (y - 1) * width;
    const rowCurr = y * width;
    const rowNext = (y + 1) * width;
    for (let x = 1; x < width - 1; x++) {
      const tl = luminance[rowPrev + x - 1] ?? 0;
      const tc = luminance[rowPrev + x] ?? 0;
      const tr = luminance[rowPrev + x + 1] ?? 0;
      const ml = luminance[rowCurr + x - 1] ?? 0;
      const mr = luminance[rowCurr + x + 1] ?? 0;
      const bl = luminance[rowNext + x - 1] ?? 0;
      const bc = luminance[rowNext + x] ?? 0;
      const br = luminance[rowNext + x + 1] ?? 0;

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 0.35);
      const pIdx = rowCurr + x;
      edgeMap[pIdx] = mag;

      if (settings.edgeBoost > 0.01 && mag > 24) {
        const idx = pIdx * 4;
        const boost = (mag - 24) * settings.edgeBoost * 0.25;
        outData[idx] = clampByte((outData[idx] ?? 0) + boost);
        outData[idx + 1] = clampByte((outData[idx + 1] ?? 0) + boost);
        outData[idx + 2] = clampByte((outData[idx + 2] ?? 0) + boost);
      }
    }
  }

  return {
    enhanced: {
      width,
      height,
      data: outData,
      timestampMs: frame.timestampMs,
    },
    luminance,
    edgeMap,
    glareMask,
  };
}
