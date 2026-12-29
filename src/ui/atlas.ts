import { geoNaturalEarth1, geoPath, geoGraticule10 } from "d3-geo";
import { feature } from "topojson-client";
import topology from "world-atlas/countries-50m.json";
import type { FeatureCollection } from "geojson";

export const WIDTH = 980;
export const HEIGHT = 520;
export const projection = geoNaturalEarth1().fitExtent([[10, 10], [WIDTH - 10, HEIGHT - 10]], { type: "Sphere" });
const path = geoPath(projection);
export const grid = path(geoGraticule10()) ?? "";
export const outline = path({ type: "Sphere" }) ?? "";

const world = feature(topology as never, topology.objects.countries as never) as unknown as FeatureCollection;
export const countries = world.features.map((shape, i) => ({
  shape, key: i, iso: String(shape.id ?? "").padStart(3, "0"),
  name: String(shape.properties?.name ?? "Unaligned territory"),
}));
let paths: string[] | undefined;
export function worldPaths() {
  return paths ??= countries.map(c => path(c.shape) ?? "");
}

// The simulation divides a nation into its capital district and outlying frontier.
const radii = new Map<number, number>();
export function districtRadius(key: number) {
  if (!radii.has(key)) radii.set(key, Math.sqrt(path.area(countries[key].shape) * .16 / Math.PI));
  return radii.get(key)!;
}
