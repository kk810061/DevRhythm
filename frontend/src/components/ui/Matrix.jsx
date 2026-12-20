import { useEffect, useRef } from "react";
import "./Matrix.css";

// Digital rain: columns of glyphs fall at their own speeds, each led by a bright head with a tail
// that fades out behind it, over two smaller, softer layers for depth. One 2D canvas, transparent,
// so it sits over whatever surface is behind it.
//
// Cheap by design: each step it fades the whole canvas a little (destination-out) and draws only the
// new head glyphs, so the work per frame is one fill plus one glyph per moving column. It runs at
// most 30 frames a second, stops while off screen or in a hidden tab, and draws one still frame
// with reduced motion.

const DEFAULT_GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789";
const FONT = "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace";
const FRAME_MS = 1000 / 30;

// Front layer at full size, then two smaller, dimmer, slower layers behind it.
const LAYERS = [
  { scale: 0.5, alpha: 0.32, pace: 0.55 },
  { scale: 0.72, alpha: 0.55, pace: 0.75 },
  { scale: 1, alpha: 1, pace: 1 },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export default function Matrix({
  color = "#2fe38a",
  headColor = "#e6fff0",
  glyphs = DEFAULT_GLYPHS,
  size = 16,
  density = 0.75,
  trail = 1,
  depth = 0.6,
  speed = 1,
  shuffle = 0.35,
  opacity = 1,
  className = "",
  style,
  ...rest
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const settingsRef = useRef(null);
  // The draw loop reads the latest props from here without restarting.
  // eslint-disable-next-line react-hooks/refs
  settingsRef.current = {
    color,
    headColor,
    glyphs: Array.from(glyphs || DEFAULT_GLYPHS).slice(0, 64),
    size: clamp(size, 8, 32),
    density: clamp(density, 0.1, 1),
    trail: clamp(trail, 0.2, 3),
    depth: clamp(depth, 0, 1),
    speed: Math.max(0, speed),
    shuffle: clamp(shuffle, 0, 1),
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!container || !canvas || !ctx) return undefined;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let width = 0;
    let height = 0;
    let layers = [];
    let raf = 0;
    let last = 0;
    let visible = true;

    const pick = (list) => list[(Math.random() * list.length) | 0];

    const newDrop = (layer, rows, startAbove) => {
      const s = settingsRef.current;
      return {
        y: startAbove ? -Math.random() * rows : Math.random() * rows,
        // Cells per second, each column its own speed.
        rate: (6 + Math.random() * 10) * layer.pace,
        // Columns rest between drops so roughly `density` of them rain at once.
        rest: Math.random() < s.density ? 0 : Math.random() * 4,
        lastRow: -1,
      };
    };

    const build = () => {
      const s = settingsRef.current;
      const rect = container.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas.width = width;
      canvas.height = height;
      layers = LAYERS.map((layer) => {
        const cell = Math.max(6, Math.round(s.size * layer.scale));
        const cols = Math.ceil(width / cell);
        const rows = Math.ceil(height / cell);
        return {
          ...layer,
          cell,
          rows,
          drops: Array.from({ length: cols }, () => newDrop(layer, rows, false)),
        };
      });
      ctx.clearRect(0, 0, width, height);
    };

    const glyphAt = (layer, s, col, row, fill, alpha) => {
      const x = col * layer.cell + layer.cell / 2;
      const y = row * layer.cell + layer.cell / 2;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fill;
      ctx.font = `${layer.cell * 0.82}px ${FONT}`;
      ctx.fillText(pick(s.glyphs), x, y);
    };

    const step = (dt) => {
      const s = settingsRef.current;
      // Fade everything drawn so far; a longer trail fades more slowly.
      const fadeRate = 2.6 / s.trail; // share of brightness lost per second, roughly
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(0,0,0,${clamp(fadeRate * dt, 0.01, 0.5)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      layers.forEach((layer, index) => {
        const front = index === LAYERS.length - 1;
        const layerAlpha = front ? 1 : layer.alpha * s.depth;
        if (layerAlpha <= 0.01) return;
        layer.drops.forEach((drop, col) => {
          if (drop.rest > 0) {
            drop.rest -= dt * s.speed;
            return;
          }
          drop.y += drop.rate * s.speed * dt;
          const row = Math.floor(drop.y);
          if (row !== drop.lastRow && row >= 0) {
            // The old head becomes part of the tail, the new one leads in the bright colour.
            if (drop.lastRow >= 0) {
              ctx.clearRect(col * layer.cell, drop.lastRow * layer.cell, layer.cell, layer.cell);
              glyphAt(layer, s, col, drop.lastRow, s.color, layerAlpha * 0.9);
            }
            glyphAt(layer, s, col, row, s.headColor, layerAlpha);
            drop.lastRow = row;
          }
          // Now and then a glyph already in the tail swaps shape.
          if (front && s.shuffle > 0 && drop.lastRow > 2 && Math.random() < s.shuffle * dt * 3) {
            const back = drop.lastRow - 1 - ((Math.random() * Math.min(12, drop.lastRow)) | 0);
            ctx.clearRect(col * layer.cell, back * layer.cell, layer.cell, layer.cell);
            glyphAt(layer, s, col, back, s.color, layerAlpha * 0.6);
          }
          if (row > layer.rows + 4) {
            Object.assign(drop, newDrop(layer, layer.rows, true), {
              rest: Math.random() < s.density ? Math.random() * 0.6 : 1 + Math.random() * 4,
            });
          }
        });
      });
      ctx.globalAlpha = 1;
    };

    const frame = (now) => {
      raf = 0;
      if (!visible || document.hidden) return;
      raf = requestAnimationFrame(frame);
      if (last && now - last < FRAME_MS) return;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : FRAME_MS / 1000;
      last = now;
      step(dt);
    };

    const start = () => {
      if (reduce) return;
      if (!raf && visible && !document.hidden) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };

    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    // With reduced motion, run the rain forward off screen once and keep that still frame.
    const still = () => {
      for (let i = 0; i < 90; i++) step(FRAME_MS / 1000);
    };

    const resizeObserver = new ResizeObserver(() => {
      build();
      if (reduce) still();
    });
    resizeObserver.observe(container);
    const intersection = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) start();
      else stop();
    });
    intersection.observe(container);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);

    build();
    if (reduce) still();
    start();
    container.dataset.ready = "";

    return () => {
      stop();
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`matrix-rain${className ? ` ${className}` : ""}`}
      style={{ ...style, "--matrix-opacity": opacity }}
      aria-hidden="true"
      {...rest}
    >
      <canvas ref={canvasRef} className="matrix-rain-canvas" />
    </div>
  );
}
