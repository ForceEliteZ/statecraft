export type Point = { x: number; y: number };
export type Camera = Point & { k: number };
export const home: Camera = { k: 1, x: 0, y: 0 };

export function move(view: Camera, start: Point, end: Point, factor: number, width: number, height: number): Camera {
  const k = Math.max(1, Math.min(12, view.k * factor));
  const axis = (a: number, b: number, offset: number, size: number) =>
    Math.min(0, Math.max(size * (1 - k), b - (a - offset) * k / view.k));
  return { k, x: axis(start.x, end.x, view.x, width), y: axis(start.y, end.y, view.y, height) };
}
