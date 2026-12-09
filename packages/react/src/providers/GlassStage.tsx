"use client";

import { useEffect, useRef, useState, type ReactNode, type UIEventHandler } from "react";
import { InStageProvider } from "./Float";
import { useGlass } from "./GlassProvider";
import { bornAt, lenses, setStageKick, useCanvasApi } from "./lens-registry";
import { FRAG, MAX_LENSES, VERT, lensOptics, lightDir, materializeStrength, type CanvasApi } from "../engine/glass-canvas";
import { motionReduced } from "../engine/motion";

/**
 * Puts the content (`<main>`) on an HTML-in-Canvas stage and draws glass that refracts the content underneath.
 *
 * - Without the stage (no API, or turned off in settings) it renders a plain `<main>`; glass is CSS blur + rim light
 * - On the stage, `<main>` becomes a child of `<canvas>` and **only the shader output** is shown.
 *   The browser fires `paint` only when content changes (scroll, input, loading), and that image is copied to the GPU
 * - Only glass **outside** the stage is drawn (registered with `useLens`). Elements inside the stage
 *   (toggle knob, segmented pill, menus opened inside) would bend their own text, so they stay CSS
 * - Fixed-position overlays inside the stage must go through `Float` (portaled out of the canvas)
 */

/* ---------- colour to rgb 0..1 (paint it on a 2D canvas so oklch etc. also work) ---------- */

function cssColorToRgb(color: string): [number, number, number] {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return [0, 0, 0];
  x.fillStyle = color;
  x.fillRect(0, 0, 1, 1);
  const d = x.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255];
}

type GL2Ext = WebGL2RenderingContext & {
  texElementSubImage2D?: (target: number, level: number, x: number, y: number, el: Element, cfg?: { width?: number; height?: number }) => void;
  texElementImage2D?: (target: number, level: number, internal: number, format: number, type: number, el: Element) => void;
};
type StageCanvas = HTMLCanvasElement & {
  requestPaint?: () => void;
  updateElementGeometry?: (el: Element, o: { canvasTransform: DOMMatrix }) => void;
};

export interface GlassStageProps {
  /** Classes for the `<main>` element (scroll container, padding, ...). */
  className?: string;
  /** Classes for the `<canvas>` when the stage is active. Default `flex-1 min-h-0 block w-full` (fills a flex column). */
  canvasClassName?: string;
  onScrollCapture?: UIEventHandler<HTMLElement>;
  children: ReactNode;
  /** Whether to use the stage. Defaults to the provider's `lens` (settings x browser support). */
  enabled?: boolean;
}

export default function GlassStage({ className = "", canvasClassName, onScrollCapture, children, enabled }: GlassStageProps) {
  const { lens } = useGlass();
  const on = enabled ?? lens;
  const apiNow = useCanvasApi();
  // WebGL context unavailable, lost (e.g. backgrounded on Android) or shader failure: fall back to plain <main>.
  // Otherwise the content would not be drawn while its hit-testing stays.
  const [failed, setFailed] = useState(false);
  if (!on || !apiNow || failed) {
    return (
      <main className={className} onScrollCapture={onScrollCapture}>
        {children}
      </main>
    );
  }
  return (
    <Stage className={className} canvasClassName={canvasClassName} onScrollCapture={onScrollCapture} api={apiNow} onFail={() => setFailed(true)}>
      {children}
    </Stage>
  );
}

function Stage({
  className,
  canvasClassName = "flex-1 min-h-0 block w-full",
  onScrollCapture,
  children,
  api,
  onFail,
}: Omit<GlassStageProps, "enabled"> & { api: CanvasApi; onFail: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current as StageCanvas | null;
    const main = mainRef.current;
    if (!canvas || !main) return;
    canvas.setAttribute("content", "drawable");
    canvas.setAttribute("layoutsubtree", "");
    main.setAttribute("drawable", "");

    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, premultipliedAlpha: true }) as GL2Ext | null;
    if (!gl || gl.isContextLost()) {
      onFail();
      return;
    }
    const sh = (t: number, src: string) => {
      const s = gl.createShader(t);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error("[glass-stage] shader failed to compile", gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const prog = gl.createProgram();
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!prog || !vs || !fs) {
      onFail();
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("[glass-stage] shader program failed to link", gl.getProgramInfoLog(prog));
      onFail();
      return;
    }
    gl.useProgram(prog);
    /* Context lost: fall back to plain <main> (no re-creation; CSS blur can draw there). */
    const onLost = (e: Event) => {
      e.preventDefault();
      onFail();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries(
      ["uContent", "uView", "uBg", "uDpr", "uHas", "uN", "uR", "uP", "uQ", "uLd", "uLi"].map((n) => [n, gl.getUniformLocation(prog, n)]),
    ) as Record<string, WebGLUniformLocation | null>;
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.uniform1i(U.uContent, 0);

    let dpr = Math.min(window.devicePixelRatio || 1, 3);
    let cw = 0, ch = 0, texW = 0, texH = 0, has = false;
    let bg: [number, number, number] = [0, 0, 0];
    const readBg = () => {
      bg = cssColorToRgb(getComputedStyle(document.body).backgroundColor);
    };
    readBg();

    /* Align hit-testing with where content is drawn (v157 with a 3D context needs it explicitly; the trial does it itself).
       **Pass the identity matrix**: <main> is drawn from the canvas origin at the same CSS-px size. Passing a pixel
       ratio (canvas.width / CSS width) is read by Chrome 157 as a CSS-px transform, stretching hit-testing and
       getBoundingClientRect by dpr. Invisible at dpr 1; on dpr > 1 phones rows become unpressable. */
    const syncGeometry = () => {
      if (api === "v157" && canvas.updateElementGeometry) {
        canvas.updateElementGeometry(main, { canvasTransform: new DOMMatrix() });
      }
    };

    const upload = () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      try {
        if (api === "v157" && gl.texElementSubImage2D) {
          const w = canvas.width, h = canvas.height;
          if (texW !== w || texH !== h) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            texW = w;
            texH = h;
          }
          gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, main, { width: w, height: h });
        } else if (gl.texElementImage2D) {
          gl.texElementImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, main);
        }
        gl.generateMipmap(gl.TEXTURE_2D);
        has = true;
      } catch (e) {
        console.error("[glass-stage] could not copy the content image", e);
        has = false;
      }
      syncGeometry();
    };

    /* Collect lens positions. Skip elements inside the stage and invisible ones. */
    const R = new Float32Array(MAX_LENSES * 4), P = new Float32Array(MAX_LENSES * 4), Q = new Float32Array(MAX_LENSES * 4);
    let lastKey = "";
    const collect = () => {
      const cr = canvas.getBoundingClientRect();
      const now = performance.now(), reduced = motionReduced();
      let n = 0;
      const keys: string[] = [];
      for (const [el, entry] of lenses) {
        const on = n < MAX_LENSES && !canvas.contains(el) && (el as HTMLElement).isConnected;
        const r = on ? el.getBoundingClientRect() : null;
        const visible = !!r && r.width > 0 && r.height > 0 && r.bottom > cr.top && r.top < cr.bottom && r.right > cr.left && r.left < cr.right
          && getComputedStyle(el).visibility !== "hidden";
        if (!visible || !r) {
          el.removeAttribute("data-lens-on");
          continue;
        }
        el.setAttribute("data-lens-on", "");
        const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        const shape = { x: r.left - cr.left, y: r.top - cr.top, w: r.width, h: r.height, radius, frost: entry.frost };
        const o = lensOptics(shape);
        const k = materializeStrength(now - (bornAt.get(el) ?? 0), reduced);
        R.set([shape.x, shape.y, shape.w, shape.h], n * 4);
        P.set([radius, o.bevel, o.thick, o.disp], n * 4);
        Q.set([entry.frost, entry.light ? o.rim : 0, o.sat, k], n * 4);
        keys.push(`${shape.x.toFixed(1)},${shape.y.toFixed(1)},${shape.w.toFixed(1)},${shape.h.toFixed(1)},${radius},${entry.frost},${entry.light},${k.toFixed(3)}`);
        n++;
      }
      return { n, key: keys.join("|") };
    };

    /* Draw only. No DOM reads or writes. */
    let lensN = 0;
    const draw = () => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.uView, cw, ch);
      gl.uniform3f(U.uBg, bg[0], bg[1], bg[2]);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform1f(U.uHas, has ? 1 : 0);
      gl.uniform1i(U.uN, lensN);
      gl.uniform4fv(U.uR, R);
      gl.uniform4fv(U.uP, P);
      gl.uniform4fv(U.uQ, Q);
      const ld = lightDir(0);
      gl.uniform2f(U.uLd, ld[0], ld[1]);
      gl.uniform1f(U.uLi, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    /* Fired only when content changes. **Inside paint, only copy; never draw.**
       Drawing WebGL inside paint (even one clear) crashed the whole tab on the Chromium 147 trial (minimal repro).
       Copying is fine, and drawing in the next rAF is fine. The cost: content shows one frame late. */
    let drawRaf = 0;
    const requestDraw = () => {
      if (!drawRaf) drawRaf = requestAnimationFrame(() => {
        drawRaf = 0;
        draw();
      });
    };
    const onPaint = () => {
      upload();
      requestDraw();
    };
    canvas.addEventListener("paint", onPaint);

    /* Track lens positions every frame only while glass may be moving (right after touch, during transitions). */
    let until = 0, raf = 0;
    const loop = () => {
      raf = 0;
      const { n, key } = collect();
      lensN = n;
      if (key !== lastKey) {
        lastKey = key;
        draw(); // inside rAF, outside paint
      }
      if (performance.now() < until) raf = requestAnimationFrame(loop);
    };
    const kick = (ms = 1200) => {
      until = Math.max(until, performance.now() + ms);
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const myKick = () => kick();
    setStageKick(myKick);
    /* Also follow glass that moves without touch (motion springs, a sheet closing after save): patrol 4x/s while lenses exist,
       and switch to per-frame tracking only when something moved. */
    const patrol = window.setInterval(() => {
      // Do not patrol while hidden.
      if (lenses.size === 0 || raf || document.hidden) return;
      const { key } = collect();
      if (key !== lastKey) kick(600);
    }, 250);
    const onInput = () => kick();
    const opts = { capture: true, passive: true } as const;
    for (const t of ["pointerdown", "pointermove", "wheel", "keydown", "transitionrun", "animationstart"]) document.addEventListener(t, onInput, opts);

    /* Size: match canvas pixels and the child <main> box. */
    const ro = new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      cw = r.width;
      ch = r.height;
      const w = Math.max(1, Math.round(cw * dpr)), h = Math.max(1, Math.round(ch * dpr));
      // Assigning clears the drawing buffer to black. Only assign on change and redraw immediately (outside paint, so drawing is fine).
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        draw();
      }
      main.style.width = `${cw}px`;
      main.style.height = `${ch}px`;
      canvas.requestPaint?.();
      kick();
    });
    ro.observe(canvas);

    /* Re-read the background colour when the theme changes. */
    const mo = new MutationObserver(() => {
      readBg();
      canvas.requestPaint?.();
      requestDraw(); // the trial has no requestPaint; redraw the background even if content did not change
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-skin", "class"] });

    canvas.requestPaint?.();
    kick();
    return () => {
      canvas.removeEventListener("paint", onPaint);
      for (const t of ["pointerdown", "pointermove", "wheel", "keydown", "transitionrun", "animationstart"]) document.removeEventListener(t, onInput, opts);
      ro.disconnect();
      mo.disconnect();
      if (raf) cancelAnimationFrame(raf);
      if (drawRaf) cancelAnimationFrame(drawRaf);
      window.clearInterval(patrol);
      canvas.removeEventListener("webglcontextlost", onLost);
      setStageKick(null, myKick);
      for (const el of lenses.keys()) el.removeAttribute("data-lens-on");
      // No loseContext(): in dev StrictMode the second run would receive the same lost context and fail.
    };
    // onFail only wraps the parent's setState; adding it would recreate the context on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  return (
    <canvas ref={canvasRef} data-glass-stage="" className={canvasClassName ?? "flex-1 min-h-0 block w-full"}>
      <main ref={mainRef} className={className} onScrollCapture={onScrollCapture}>
        <InStageProvider>{children}</InStageProvider>
      </main>
    </canvas>
  );
}
