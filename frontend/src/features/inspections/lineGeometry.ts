export const UPBOUND_LINE: [number, number][] = [
  [22.725, 108.08],
  [22.755, 108.15],
  [22.788, 108.22],
  [22.812, 108.27],
  [22.8273, 108.3188],
  [22.836, 108.348],
  [22.844, 108.375],
  [22.851, 108.395],
  [22.8601, 108.4358],
  [22.875, 108.485],
  [22.892, 108.54],
  [22.915, 108.61],
  [22.935, 108.66],
  [22.955, 108.72],
];

export const DOWNBOUND_LINE: [number, number][] = UPBOUND_LINE.map(
  ([lat, lng], idx) => {
    const offsetLat = idx % 2 === 0 ? -0.0028 : -0.0022;
    const offsetLng = idx % 2 === 0 ? -0.0012 : -0.0018;
    return [lat + offsetLat, lng + offsetLng] as [number, number];
  },
);

export function interpolateAlongLine(
  line: [number, number][],
  t: number,
): { lat: number; lng: number } {
  if (line.length === 0) return { lat: 0, lng: 0 };
  if (line.length === 1) return { lat: line[0][0], lng: line[0][1] };

  const clamped = Math.max(0, Math.min(1, t));
  const segLens: number[] = [];
  let total = 0;
  for (let i = 1; i < line.length; i++) {
    const d = Math.hypot(
      line[i][0] - line[i - 1][0],
      line[i][1] - line[i - 1][1],
    );
    segLens.push(d);
    total += d;
  }
  if (total === 0) return { lat: line[0][0], lng: line[0][1] };

  let target = clamped * total;
  for (let i = 0; i < segLens.length; i++) {
    if (target <= segLens[i]) {
      const ratio = segLens[i] === 0 ? 0 : target / segLens[i];
      return {
        lat: line[i][0] + (line[i + 1][0] - line[i][0]) * ratio,
        lng: line[i][1] + (line[i + 1][1] - line[i][1]) * ratio,
      };
    }
    target -= segLens[i];
  }
  const last = line[line.length - 1];
  return { lat: last[0], lng: last[1] };
}
