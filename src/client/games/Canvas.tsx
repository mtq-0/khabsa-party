/**
 * Drawing surface: Canvas 2D, pointer events (mouse, touch, pen) with coalesced points, quantised to a
 * 0..1000 grid (4:3), smoothed with quadratic curves. Points closer than ~3 units are dropped and live
 * chunks are batched every 50 ms, so a stroke costs a few hundred bytes on the wire.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { BRUSH_SIZES, DRAW_COLORS, type Stroke } from '../../shared/protocol.ts';
import { Icon } from '../art/Icons.tsx';
import { lastSync, on, sendDraw } from '../net/room.ts';

const RATIO = 0.75;

export function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[], w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    const p = s.p;
    if (p.length < 2) continue;
    ctx.globalCompositeOperation = s.c === -1 ? 'destination-out' : 'source-over';
    ctx.strokeStyle = s.c === -1 ? '#000' : DRAW_COLORS[s.c] ?? '#1A1423';
    ctx.lineWidth = (BRUSH_SIZES[s.w] ?? 6) * (w / 1000);
    ctx.beginPath();
    const X = (i: number) => (p[i] / 1000) * w;
    const Y = (i: number) => (p[i + 1] / 1000) * h;
    ctx.moveTo(X(0), Y(0));
    if (p.length === 2) ctx.lineTo(X(0) + 0.1, Y(0));
    for (let i = 2; i < p.length - 2; i += 2) {
      const mx = (X(i) + X(i + 2)) / 2;
      const my = (Y(i) + Y(i + 2)) / 2;
      ctx.quadraticCurveTo(X(i), Y(i), mx, my);
    }
    if (p.length > 2) ctx.lineTo(X(p.length - 2), Y(p.length - 2));
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

export interface CanvasProps {
  strokes: Stroke[];
  canDraw: boolean;
  color: number;
  size: number;
  maxPoints?: number;
  /** live chunk while drawing (group id in s.g) */
  onChunk?: (s: Stroke) => void;
  /** the finished stroke */
  onStroke?: (s: Stroke) => void;
  className?: string;
  label?: string;
}

export function DrawCanvas({ strokes, canDraw, color, size, maxPoints = 2000, onChunk, onStroke, className = '', label = 'لوحة الرسم' }: CanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cur = useRef<Stroke | null>(null);
  const sentIdx = useRef(0);
  const group = useRef(Math.floor(Math.random() * 1e5));
  const flushT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const canDrawRef = useRef(canDraw);
  canDrawRef.current = canDraw;

  // size to container, DPR aware
  useEffect(() => {
    const c = ref.current!;
    const ro = new ResizeObserver(() => {
      const w = c.clientWidth;
      const h = w * RATIO;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.height = `${h}px`;
      setDims({ w: c.width, h: c.height });
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const redraw = useCallback(() => {
    const c = ref.current;
    if (!c || !dims.w) return;
    const ctx = c.getContext('2d')!;
    paint(ctx, cur.current ? [...strokes, cur.current] : strokes, dims.w, dims.h);
  }, [strokes, dims]);
  useEffect(redraw, [redraw]);

  const flush = () => {
    flushT.current = null;
    const s = cur.current;
    if (!s || !onChunk) return;
    // chunk = last sent point + new points, so the line stays continuous
    const from = Math.max(0, sentIdx.current - 2);
    if (s.p.length - from < 4) return;
    onChunk({ c: s.c, w: s.w, p: s.p.slice(from), g: s.g });
    sentIdx.current = s.p.length;
  };

  const pt = (e: PointerEvent | React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return [Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 1000), Math.round(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * 1000)];
  };
  const down = (e: React.PointerEvent) => {
    if (!canDraw) return;
    e.preventDefault();
    ref.current!.setPointerCapture(e.pointerId);
    group.current += 1;
    cur.current = { c: color, w: size, p: pt(e), g: group.current };
    sentIdx.current = 0;
    redraw();
  };
  const move = (e: React.PointerEvent) => {
    const s = cur.current;
    if (!s) return;
    const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of evs) {
      if (s.p.length / 2 >= maxPoints) break;
      const [x, y] = pt(ev);
      const lx = s.p[s.p.length - 2];
      const ly = s.p[s.p.length - 1];
      if ((x - lx) ** 2 + (y - ly) ** 2 < 9) continue;
      s.p.push(x, y);
    }
    redraw();
    if (onChunk && !flushT.current) flushT.current = setTimeout(flush, 50);
  };
  const up = () => {
    const s = cur.current;
    if (!s) return;
    if (!canDrawRef.current) {
      // the turn ended while the line was being drawn: it would be rejected anyway
      cur.current = null;
      redraw();
      return;
    }
    if (flushT.current) clearTimeout(flushT.current);
    flushT.current = null;
    if (onChunk) {
      const from = Math.max(0, sentIdx.current - 2);
      if (s.p.length - from >= 2) onChunk({ c: s.c, w: s.w, p: s.p.slice(from), g: s.g });
    }
    cur.current = null;
    onStroke?.(s);
  };
  return <canvas ref={ref} className={`draw-canvas ${canDraw ? 'can' : ''} ${className}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} aria-label={label} role="img" style={{ touchAction: canDraw ? 'none' : 'auto' }} />;
}

export function Tools({ color, size, setColor, setSize, onUndo, onClear, colors = true }: { color: number; size: number; setColor: (c: number) => void; setSize: (s: number) => void; onUndo?: () => void; onClear?: () => void; colors?: boolean }) {
  return (
    <div className="tools">
      {colors && (
        <div className="tool-colors" role="radiogroup" aria-label="الألوان">
          {DRAW_COLORS.map((c, i) => (
            <button key={c} role="radio" aria-checked={color === i} className={`swatch sm ${color === i ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(i)} aria-label={`لون ${i + 1}`} />
          ))}
          <button role="radio" aria-checked={color === -1} className={`tool-btn ${color === -1 ? 'on' : ''}`} onClick={() => setColor(-1)} aria-label="ممحاة">
            <Icon name="eraser" />
          </button>
        </div>
      )}
      <div className="tool-sizes" role="radiogroup" aria-label="حجم الفرشاة">
        {BRUSH_SIZES.map((s, i) => (
          <button key={s} role="radio" aria-checked={size === i} className={`size-dot ${size === i ? 'on' : ''}`} onClick={() => setSize(i)} aria-label={`حجم ${i + 1}`}>
            <i style={{ width: 4 + i * 5, height: 4 + i * 5 }} />
          </button>
        ))}
        {onUndo && (
          <button className="tool-btn" onClick={onUndo} aria-label="تراجع">
            <Icon name="undo" />
          </button>
        )}
        {onClear && (
          <button className="tool-btn" onClick={onClear} aria-label="امسح الكل">
            <Icon name="trash" />
          </button>
        )}
      </div>
    </div>
  );
}

/** Shared live canvas (draw & guess): strokes come from the room; the drawer streams chunks. */
export function useSharedCanvas(key: string, live = false) {
  const [strokes, setStrokes] = useState<Stroke[]>(() => lastSync.get(key) ?? []);
  useEffect(() => {
    setStrokes(lastSync.get(key) ?? []);
    const offs = [
      on('sync', (m) => m.k === key && setStrokes(m.strokes)),
      on('draw', (m) => {
        if (m.k !== key) return;
        if (m.op === 'clear') setStrokes([]);
        else if (m.op === 'undo') setStrokes((l) => removeLastGroup(l));
        else if (m.s) setStrokes((l) => [...l, m.s!]);
      }),
    ];
    return () => offs.forEach((f) => f());
  }, [key]);
  const add = (s: Stroke) => {
    setStrokes((l) => [...l, s]);
    sendDraw(key, s);
  };
  return {
    strokes,
    onChunk: add,
    undo: () => {
      setStrokes((l) => removeLastGroup(l));
      sendDraw(key, undefined, 'undo');
    },
    clear: () => {
      setStrokes([]);
      sendDraw(key, undefined, 'clear');
    },
    setStrokes,
    live,
  };
}

export function removeLastGroup(l: Stroke[]): Stroke[] {
  const last = l[l.length - 1];
  if (!last) return l;
  return last.g === undefined ? l.slice(0, -1) : l.filter((s) => s.g !== last.g);
}

/** Read-only drawing (results, galleries). */
export function Drawing({ strokes, className = '' }: { strokes: Stroke[]; className?: string }) {
  return <DrawCanvas strokes={strokes} canDraw={false} color={0} size={1} className={`readonly ${className}`} />;
}
