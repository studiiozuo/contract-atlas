import { lineRadial, curveLinearClosed } from 'd3';

/** Closed radial path from [angle (0 = up), radius] pairs, D3 convention. */
export function lineRadialClosed(points: [number, number][]): string {
  // d3.lineRadial measures angles clockwise from 12 o'clock; ours start at -π/2 from 3 o'clock.
  return lineRadial<[number, number]>().angle((d) => d[0] + Math.PI / 2).radius((d) => d[1]).curve(curveLinearClosed)(points) ?? '';
}
