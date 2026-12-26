import type { ThermalLimits } from "../sim/types";

// One temperature scale for the map, the legend and the readouts.
// Blue is safe, the pale middle sits exactly on the tube limit (55°C), and warm colours always mean lost output.

const STOPS: [number, number, number, number][] = [
  [20, 26, 46, 92], [32, 48, 96, 164], [44, 116, 166, 212], [55, 226, 222, 210], [62, 250, 200, 122], [70, 247, 145, 50], [85, 222, 46, 36], [97, 146, 10, 62],
];

export function heatRgb(t: number): [number, number, number] {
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
export const heatCss = (t: number) => `rgb(${heatRgb(t).map(Math.round).join(",")})`;

/** Limits of a vacuum tube, used for the legend and the contour lines. */
export const TUBE_LIMITS: ThermalLimits = { normal: 55, warning: 70, critical: 85, shutdown: 95 };
/** Where point-contact germanium starts to slow down: its own line on the map in the 1950s. */
export const GERMANIUM_LIMIT = 36;
export const GERMANIUM_COLOR = 0x7dffd0;
export const HEAT_ZONES = [
  { key: "fine", from: 20, to: 55 }, { key: "warm", from: 55, to: 70 }, { key: "throttle", from: 70, to: 85 }, { key: "critical", from: 85, to: 95 }, { key: "trip", from: 95, to: 100 },
] as const;

export function heatZone(t: number, lim: ThermalLimits): number {
  return t >= lim.shutdown ? 4 : t >= lim.critical ? 3 : t >= lim.warning ? 2 : t > lim.normal ? 1 : 0;
}
export const ZONE_COLORS = [0x8fc4f0, 0xfad08a, 0xff9a3c, 0xff4a3a, 0xff3a8a];
