import React, { useEffect, useMemo, useRef, useState } from 'react';
import { media } from '../../lib/media';
import { CELL_NODE, CELL_NODE_IDS, CELLS_IMAGE_SCALE, DISPLAY_HEIGHT, DISPLAY_WIDTH } from '../../lib/mapProjection';

export const MAP_PALETTE: Record<string, string> = {
  an: '#b5452f',
  xiao: '#2f4a7a',
  yin: '#4e7a45',
  li: '#7a4f86',
  han: '#c3922c',
  canglang: '#3e3b37',
  qu: '#8a5a3a',
};

export function mapColorFor(factionId: string, fallback?: string): string {
  return MAP_PALETTE[factionId] || fallback || '#6b6256';
}

export function sealTextColor(factionId: string): string {
  return factionId === 'han' ? '#2b241b' : '#f4ecd6';
}

let cellsPromise: Promise<ImageData> | null = null;
function loadCells(): Promise<ImageData> {
  if (!cellsPromise) {
    cellsPromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) { reject(new Error('canvas')); return; }
        ctx.drawImage(img, 0, 0);
        resolve(ctx.getImageData(0, 0, canvas.width, canvas.height));
      };
      img.onerror = () => { cellsPromise = null; reject(new Error('cells')); };
      img.src = media('map-cells_v1.png');
    });
  }
  return cellsPromise;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

export interface TerritoryLabel { factionId: string; name: string; x: number; y: number; size: number }

export function PoliticalOverlay({ owners, names, colors, scale }: {
  owners: Record<string, string>;
  names: Record<string, string>;
  colors: Record<string, string>;
  scale: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cells, setCells] = useState<ImageData | null>(null);
  const [labels, setLabels] = useState<TerritoryLabel[]>([]);
  const ownerKey = useMemo(() => Object.entries(owners).sort().map(([k, v]) => `${k}:${v}`).join('|'), [owners]);
  const colorKey = useMemo(() => Object.entries(colors).sort().map(([k, v]) => `${k}:${v}`).join('|'), [colors]);

  useEffect(() => {
    let alive = true;
    loadCells().then((data) => { if (alive) setCells(data); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!cells || !canvas) return;
    const { width: W, height: H, data: src } = cells;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const factionIds: string[] = [];
    const factionIndex = new Map<string, number>();
    const nodeFaction = new Int16Array(CELL_NODE_IDS.length).fill(-1);
    CELL_NODE_IDS.forEach((nodeId, i) => {
      const f = owners[nodeId];
      if (!f) return;
      if (!factionIndex.has(f)) { factionIndex.set(f, factionIds.length); factionIds.push(f); }
      nodeFaction[i] = factionIndex.get(f)!;
    });
    const rgb = factionIds.map((f) => hexToRgb(colors[f] || '#6b6256'));
    const fmap = new Int16Array(W * H).fill(-1);
    for (let p = 0; p < W * H; p += 1) {
      const cell = (src[p * 4] << 8) | src[p * 4 + 1];
      if (cell > 0 && cell <= CELL_NODE.length) fmap[p] = nodeFaction[CELL_NODE[cell - 1]];
    }
    const out = ctx.createImageData(W, H);
    const o = out.data;
    const sx = new Float64Array(factionIds.length), sy = new Float64Array(factionIds.length), n = new Float64Array(factionIds.length);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const p = y * W + x;
        const f = fmap[p];
        if (f < 0) continue;
        const r = x + 1 < W ? fmap[p + 1] : f, d = y + 1 < H ? fmap[p + W] : f;
        const l = x > 0 ? fmap[p - 1] : f, u = y > 0 ? fmap[p - W] : f;
        const border = (r >= 0 && r !== f) || (d >= 0 && d !== f) || (l >= 0 && l !== f) || (u >= 0 && u !== f);
        const c = rgb[f];
        if (border) { o[p * 4] = 70; o[p * 4 + 1] = 42; o[p * 4 + 2] = 30; o[p * 4 + 3] = 210; }
        else { o[p * 4] = c[0]; o[p * 4 + 1] = c[1]; o[p * 4 + 2] = c[2]; o[p * 4 + 3] = 108; }
        sx[f] += x; sy[f] += y; n[f] += 1;
      }
    }
    ctx.putImageData(out, 0, 0);
    const next: TerritoryLabel[] = [];
    factionIds.forEach((f, i) => {
      if (n[i] < 60) return;
      let mx = sx[i] / n[i], my = sy[i] / n[i];
      if (fmap[Math.round(my) * W + Math.round(mx)] !== i) {
        let best = Infinity;
        for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
          if (fmap[y * W + x] !== i) continue;
          const dd = (x - mx) ** 2 + (y - my) ** 2;
          if (dd < best) { best = dd; mx = x; my = y; }
        }
      }
      const unit = 1 / CELLS_IMAGE_SCALE;
      next.push({ factionId: f, name: names[f] || f, x: mx * unit, y: my * unit, size: Math.max(30, Math.min(110, Math.sqrt(n[i] * unit * unit) * 0.11)) * 1.6 });
    });
    setLabels(next);
  }, [cells, ownerKey, colorKey]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: DISPLAY_WIDTH * scale, height: DISPLAY_HEIGHT * scale, pointerEvents: 'none' }}
      />
      {labels.map((l) => (
        <div
          key={l.factionId}
          className="map-territory-label"
          style={{
            left: l.x * scale,
            top: l.y * scale,
            fontSize: Math.max(14, l.size * scale),
            color: colors[l.factionId],
          }}
        >
          {l.name}
        </div>
      ))}
    </>
  );
}

export interface PlateInput { id: string; x: number; y: number; iconSize: number; name: string; isCapital: boolean }
export interface PlatePlacement { left: number; top: number; fontSize: number }

export function placePlates(items: PlateInput[], k: number): Record<string, PlatePlacement> {
  const boxes: { x: number; y: number; w: number; h: number }[] = items.map((c) => ({
    x: c.x - c.iconSize * 0.38, y: c.y - c.iconSize * 0.65, w: c.iconSize * 0.76, h: c.iconSize * 0.75,
  }));
  const hit = (r: { x: number; y: number; w: number; h: number }) => boxes.some((o) => r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y);
  const order = items.slice().sort((a, b) => Number(b.isCapital) - Number(a.isCapital));
  const out: Record<string, PlatePlacement> = {};
  for (const c of order) {
    const fs = Math.round((c.isCapital ? 15 : 12.5) * Math.max(0.85, Math.min(1.2, k)));
    const pw = c.name.length * fs * 1.04 + fs + 12, ph = fs * 1.25 + 4;
    const left = c.x - c.iconSize / 2, top = c.y - c.iconSize * 0.8;
    const bottom = top + c.iconSize * 0.95, mid = top + c.iconSize * 0.5;
    const cands: [number, number][] = [
      [c.x - pw / 2, bottom], [left + c.iconSize * 0.9, mid - ph / 2], [left + c.iconSize * 0.1 - pw, mid - ph / 2],
      [c.x - pw / 2, top - ph + 2], [left + c.iconSize * 0.8, bottom - 2], [left + c.iconSize * 0.2 - pw, bottom - 2],
      [c.x - pw / 2, bottom + ph], [left + c.iconSize * 0.9, top - ph / 2],
    ];
    let pos = cands[0];
    for (const cd of cands) { if (!hit({ x: cd[0], y: cd[1], w: pw, h: ph })) { pos = cd; break; } }
    boxes.push({ x: pos[0], y: pos[1], w: pw, h: ph });
    out[c.id] = { left: pos[0], top: pos[1], fontSize: fs };
  }
  return out;
}
