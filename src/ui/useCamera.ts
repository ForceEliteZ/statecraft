import { useEffect, useRef, useState, type PointerEvent } from "react";
import { HEIGHT, WIDTH } from "./atlas";
import { home, move, type Point } from "./camera";

const center = { x: WIDTH / 2, y: HEIGHT / 2 };
function geometry(points: Map<number, Point>) {
  const [a, b] = [...points.values()];
  if (!b) return { center: a, distance: 1 };
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}

export function useCamera() {
  const ref = useRef<SVGSVGElement>(null);
  const [view, set] = useState(home);
  const points = useRef(new Map<number, Point>());
  const origin = useRef({ x: 0, y: 0 });
  const dragged = useRef(false);

  function local(e: { clientX: number; clientY: number }) {
    const inverse = ref.current!.getScreenCTM()!.inverse();
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse);
  }

  function zoom(factor: number, at = center) {
    set(v => move(v, at, at, factor, WIDTH, HEIGHT));
  }

  useEffect(() => {
    const svg = ref.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? HEIGHT : 1);
      zoom(Math.exp(-Math.max(-300, Math.min(300, delta)) * (e.ctrlKey ? 0.012 : 0.002)), local(e));
    }
    svg.addEventListener("wheel", wheel, { passive: false });
    return () => svg.removeEventListener("wheel", wheel);
  }, []);

  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || points.current.size >= 2) return;
    dragged.current = points.current.size > 0;
    origin.current = { x: e.clientX, y: e.clientY };
    points.current.set(e.pointerId, local(e));
    (e.target as Element).setPointerCapture(e.pointerId);
  }
  function pan(e: PointerEvent<SVGSVGElement>) {
    const active = points.current;
    if (!active.has(e.pointerId)) return false;
    if (!dragged.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) < 4) return true;
    dragged.current = true;
    const from = geometry(active);
    active.set(e.pointerId, local(e));
    const to = geometry(active);
    set(v => move(v, from.center, to.center, to.distance / from.distance, WIDTH, HEIGHT));
    return true;
  }
  function end(e: PointerEvent<SVGSVGElement>) { points.current.delete(e.pointerId); }
  function focus(x: number, y: number) {
    set(move(home, { x, y }, center, 4.5, WIDTH, HEIGHT));
  }

  return { ref, view, zoom, focus, reset: () => set(home), pan,
    events: {
      onPointerDown: down, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end,
      onClickCapture(e: React.MouseEvent) { if (dragged.current && e.detail) e.stopPropagation(); },
      onKeyDown(e: React.KeyboardEvent) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const delta: Record<string, number[]> = { ArrowUp: [0, 55], ArrowDown: [0, -55], ArrowLeft: [55, 0], ArrowRight: [-55, 0] };
        if (e.key === "+" || e.key === "=") zoom(1.4);
        else if (e.key === "-") zoom(1 / 1.4);
        else if (e.key === "0") set(home);
        else if (delta[e.key]) {
          const [x, y] = delta[e.key];
          set(v => move(v, { x: 0, y: 0 }, { x, y }, 1, WIDTH, HEIGHT));
        } else return;
        e.preventDefault();
      },
    },
  };
}
