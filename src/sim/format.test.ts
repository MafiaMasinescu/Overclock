import { expect, it } from "vitest";
import { fmtBytes, fmtFlops, fmtOps, fmtW } from "./format";

it("every era reads its numbers in units of its own size", () => {
  expect([fmtBytes(80), fmtBytes(2400), fmtBytes(256 * 1024), fmtBytes(4 * 1024 ** 2), fmtBytes(64 * 1024 ** 3), fmtBytes(1.5 * 1024 ** 4)]).toEqual(["80 B", "2.3 KiB", "256.0 KiB", "4 MiB", "64 GiB", "1.5 TiB"]);
  expect([fmtOps(90e3), fmtOps(7e6), fmtOps(120e6), fmtOps(30e9), fmtOps(1.7e12)]).toEqual(["90k ops", "7M ops", "120M ops", "30G ops", "1.7T ops"]);
  expect([fmtW(300), fmtW(4200), fmtW(90000), fmtW(2.4e6)]).toEqual(["300 W", "4.20 kW", "90.0 kW", "2.40 MW"]);
  expect(fmtFlops(1.5e12)).toBe("1.50 TFLOPS");
});
