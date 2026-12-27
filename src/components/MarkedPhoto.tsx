import React, { useEffect, useRef, useState } from 'react';
import { BankImage } from '../BankImage';
import type { Mark } from '../lib/explain';

interface Props extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string;
  marks: Mark[];
  eager?: boolean;
  /** Padding of the image inside the box, in pixels. */
  pad?: number;
  /** Turns the numbers back upright when the picture is rotated. */
  upright?: number;
}

/**
 * A photo with numbered circles on it. It must be the only thing in a positioned box:
 * the circles are laid over that box and fitted the same way as an object-contain image.
 */
export function MarkedPhoto({ src, marks, pad = 0, upright = 0, onLoad, ...img }: Props) {
  const svg = useRef<SVGSVGElement | null>(null);
  const [size, setSize] = useState({ src: '', w: 0, h: 0 });
  const [scale, setScale] = useState(0); // screen pixels per image pixel, so lines and numbers keep one size
  const shown = size.src === src && size.w > 0 && marks.length > 0;

  useEffect(() => {
    const el = svg.current;
    if (!shown || !el) return;
    const measure = () => setScale(Math.min(el.clientWidth / size.w, el.clientHeight / size.h));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [shown, size]);

  const px = scale ? 1 / scale : 0;
  const circles = px === 0 ? [] : marks.flatMap(m => m.circles.map(([x, y, r], i) => (
    { key: `${m.n}-${i}`, n: m.n, cx: x * size.w, cy: y * size.h, radius: r * size.w })));
  const badge = 8.5 * px;
  const inside = (v: number, max: number) => Math.min(max - badge, Math.max(badge, v));
  const placed: [number, number][] = [];
  // Numbers sit at the upper right of their circle, or further round it when another number is already there.
  const badgeAt = (cx: number, cy: number, radius: number): [number, number] => {
    const spots = [-45, -135, 45, 135, -90, 0, 90, 180].map(a => {
      const t = (a * Math.PI) / 180;
      return [inside(cx + radius * Math.cos(t), size.w), inside(cy + radius * Math.sin(t), size.h)] as [number, number];
    });
    const spot = spots.find(([x, y]) => placed.every(([a, b]) => Math.hypot(x - a, y - b) >= 2 * badge)) ?? spots[0];
    placed.push(spot);
    return spot;
  };
  return (
    <>
      <BankImage {...img} src={src} onLoad={e => {
        setSize({ src, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
        onLoad?.(e);
      }} />
      {shown && (
        <svg ref={svg} viewBox={`0 0 ${size.w} ${size.h}`} className="photo-marks" style={{ inset: pad, width: `calc(100% - ${2 * pad}px)`, height: `calc(100% - ${2 * pad}px)` }} aria-hidden="true">
          {circles.map(({ key, cx, cy, radius }) => (
            <g key={key}>
              <circle cx={cx} cy={cy} r={radius} className="photo-mark-edge" strokeWidth={4.5 * px} />
              <circle cx={cx} cy={cy} r={radius} className="photo-mark-line" strokeWidth={2 * px} />
            </g>
          ))}
          {/* Numbers go on top of every circle. */}
          {circles.map(({ key, n, cx, cy, radius }) => {
            const [bx, by] = badgeAt(cx, cy, radius);
            return (
              <g key={key}>
                <circle cx={bx} cy={by} r={badge} className="photo-mark-badge" strokeWidth={1.2 * px} />
                <text x={bx} y={by} fontSize={11.5 * px} textAnchor="middle" dominantBaseline="central" transform={upright ? `rotate(${-upright} ${bx} ${by})` : undefined}>{n}</text>
              </g>
            );
          })}
        </svg>
      )}
    </>
  );
}
