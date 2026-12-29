/// <reference types="vite/client" />

declare module "world-atlas/countries-50m.json" {
  const value: {
    type: string;
    objects: Record<string, unknown>;
    arcs: unknown[];
    transform?: unknown;
  };
  export default value;
}
