import type { ThermalLimits } from "../sim/types";

// One temperature scale for the map, the legend and the readouts.
// Blue is safe, the pale middle sits exactly on the tube limit (55°C), and warm colours always mean lost output.

const STOPS: [number, number, number, number][] = [
  [20, 26, 46, 92], [32, 48, 96, 164], [44, 116, 166, 212], [55, 226, 222, 210], [62, 250, 200, 122], [70, 247, 145, 50], [85, 222, 46, 36], [97, 146, 10, 62],
];

/** Every era has its own limits. The colours were chosen for tubes, so other temperatures are first read on that scale. */
const TUBE_SCALE: ThermalLimits = { normal: 55, warning: 70, critical: 85, shutdown: 95 };
function onTubeScale(t: number, lim: ThermalLimits): number {
  if (lim === TUBE_SCALE || lim.normal === 55 && lim.shutdown === 95) return t;
  const from = [20, lim.normal, lim.warning, lim.critical, lim.shutdown], to = [20, 55, 70, 85, 95];
  for (let i = 1; i < 5; i++) if (t <= from[i] || i === 4) return to[i - 1] + ((t - from[i - 1]) / (from[i] - from[i - 1])) * (to[i] - to[i - 1]);
  return t;
}

export const heatRgb = (t: number, lim: ThermalLimits) => rgb(onTubeScale(t, lim));
function rgb(t: number): [number, number, number] {
  if (t <= STOPS[0][0]) return [STOPS[0][1], STOPS[0][2], STOPS[0][3]];
  for (let i = 1; i < STOPS.length; i++) {
    if (t <= STOPS[i][0]) {
      const a = STOPS[i - 1], b = STOPS[i], k = (t - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
    }
  }
  const l = STOPS[STOPS.length - 1];
  return [l[1], l[2], l[3]];
}
export const heatCss = (t: number, lim: ThermalLimits) => `rgb(${heatRgb(t, lim).map(Math.round).join(",")})`;

/** The legend's five zones for a set of limits. */
export const heatZones = (l: ThermalLimits) => [
  { key: "fine", from: 20, to: l.normal }, { key: "warm", from: l.normal, to: l.warning }, { key: "throttle", from: l.warning, to: l.critical }, { key: "critical", from: l.critical, to: l.shutdown }, { key: "trip", from: l.shutdown, to: l.shutdown + 5 },
] as const;

export function heatZone(t: number, lim: ThermalLimits): number {
  return t >= lim.shutdown ? 4 : t >= lim.critical ? 3 : t >= lim.warning ? 2 : t > lim.normal ? 1 : 0;
}
export const ZONE_COLORS = [0x8fc4f0, 0xfad08a, 0xff9a3c, 0xff4a3a, 0xff3a8a];
