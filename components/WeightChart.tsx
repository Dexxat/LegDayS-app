'use client';
import { useEffect, useRef, useState } from 'react';
import { fmtDate, fmtDateLong, iso, parse } from '@/lib/dates';
import { daysBetween, fmtKg, niceScale, type Point } from '@/lib/pesos';

const H = 240, M = { t: 30, r: 18, b: 30, l: 48 };

/** Evolución del peso de un ejercicio: una línea, un punto por día (la mejor serie), con tooltip al pasar el dedo o el mouse. */
export default function WeightChart({ points, from, to }: { points: Point[]; from: string; to: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const span = Math.max(1, daysBetween(from, to));
  const ticks = niceScale(Math.min(...points.map((p) => p.weight)), Math.max(...points.map((p) => p.weight)));
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const x = (day: string) => M.l + (daysBetween(from, day) / span) * (w - M.l - M.r);
  const y = (v: number) => M.t + (1 - (v - lo) / (hi - lo || 1)) * (H - M.t - M.b);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.weight).toFixed(1)}`).join('');
  const mid = iso(new Date((parse(from).getTime() + parse(to).getTime()) / 2));
  const xLabels = w > 420 ? [from, mid, to] : [from, to];

  function nearest(clientX: number) {
    const r = box.current!.getBoundingClientRect(); const px = clientX - r.left;
    let best = 0, dist = Infinity;
    points.forEach((p, i) => { const d = Math.abs(x(p.day) - px); if (d < dist) { dist = d; best = i; } });
    setHover(best);
  }

  const dense = points.length > 30;
  const hp = hover !== null ? points[hover] : null;
  const last = points[points.length - 1];

  return (
    <div className="wchart" ref={box} onPointerMove={(e) => nearest(e.clientX)} onPointerDown={(e) => nearest(e.clientX)} onPointerLeave={() => setHover(null)}>
      <svg width={w} height={H} role="img" aria-label={`Evolución del peso: de ${fmtKg(points[0].weight)} a ${fmtKg(last.weight)}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={w - M.r} y1={y(t)} y2={y(t)} className="wc-grid" />
            <text x={M.l - 8} y={y(t)} className="wc-axis" textAnchor="end" dominantBaseline="middle">{String(t).replace('.', ',')}</text>
          </g>))}
        <text x={M.l - 8} y={M.t - 16} className="wc-axis" textAnchor="end">kg</text>
        {xLabels.map((d, i) => (
          <text key={d + i} x={x(d)} y={H - 8} className="wc-axis" textAnchor={i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}>{fmtDate(d)}</text>))}
        {hp && <line x1={x(hp.day)} x2={x(hp.day)} y1={M.t} y2={H - M.b} className="wc-cross" />}
        {points.length > 1 && <path d={path} className="wc-line" />}
        {/* Con muchos puntos (año) se dibuja solo la línea; el punto aparece al pasar el dedo y en el último valor */}
        {points.map((p, i) => (dense && hover !== i && i !== points.length - 1) ? null : <circle key={p.day} cx={x(p.day)} cy={y(p.weight)} r={hover === i ? 6 : 4} className="wc-dot" />)}
        {/* Etiqueta directa solo en el último punto */}
        {hover === null && <text x={Math.min(x(last.day), w - M.r)} y={y(last.weight) - 12} className="wc-val" textAnchor="end">{fmtKg(last.weight)}</text>}
      </svg>
      {hp && (
        <div className="wc-tip" style={{ left: Math.min(Math.max(x(hp.day), 70), w - 70), top: Math.max(y(hp.weight) - 14, 0) }}>
          <strong className="num">{fmtKg(hp.weight)}</strong>{hp.reps ? <span className="num"> × {hp.reps}</span> : null}
          <span className="muted">{fmtDateLong(hp.day)}</span>
        </div>)}
    </div>
  );
}
