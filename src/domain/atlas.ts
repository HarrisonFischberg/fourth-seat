type Point = { lat: number; lon: number };
type Pin = { x: number; y: number; ids: string[] };
type Atlas = { cx: number; cy: number; pixelsPerKm: number; pins: Pin[] };

const radians = Math.PI / 180;
const earthKm = 6371;
const margin = 26;
const target = 50;

function checkPoint(p: Point) {
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) {
    throw new RangeError('Invalid atlas coordinates');
  }
}

function order(a: string, b: string) {
  return a === b ? 0 : a < b ? -1 : 1;
}

// Each existing pair is already disjoint. After moving a centroid, recheck only
// that cluster, including neighbors passed earlier. Keep every venue selectable.
function place(pins: Pin[], pin: Pin) {
  for (;;) {
    let nearest = -1;
    let distance = Infinity;
    for (let i = 0; i < pins.length; i++) {
      const other = pins[i]!;
      const dx = other.x - pin.x;
      const dy = other.y - pin.y;
      // Native hit boxes are square. Diagonal circles alone can still overlap.
      if (Math.abs(dx) >= target || Math.abs(dy) >= target) continue;
      const squared = dx * dx + dy * dy;
      if (squared < distance) {
        nearest = i;
        distance = squared;
      }
    }
    if (nearest === -1) break;
    const other = pins.splice(nearest, 1)[0]!;
    const fraction = other.ids.length / (other.ids.length + pin.ids.length);
    pin.x += fraction * (other.x - pin.x);
    pin.y += fraction * (other.y - pin.y);
    // Append the smaller list so thousands of coincident stores stay inexpensive.
    if (other.ids.length > pin.ids.length) [pin.ids, other.ids] = [other.ids, pin.ids];
    for (const id of other.ids) pin.ids.push(id);
  }
  pins.push(pin);
}

/**
 * North-up spherical azimuthal equidistant projection. A single venue's radial
 * distance and bearing are exact on the same sphere used by venueDistanceKm.
 * Cluster positions are screen centroids. Only public venues in range appear.
 */
export function projectAtlas(
  origin: Point,
  venues: readonly (Point & { id: string })[],
  width: number,
  height: number,
  radiusKm: number,
): Atlas {
  checkPoint(origin);
  if (![width, height, radiusKm].every(Number.isFinite) || width < 0 || height < 0 || radiusKm <= 0) {
    throw new RangeError('Invalid atlas size or range');
  }
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(0, Math.min(cx, cy) - margin);
  const pixelsPerKm = radius / radiusKm;
  const pins: Pin[] = [];
  if (!Number.isFinite(pixelsPerKm)) throw new RangeError('Invalid atlas scale');
  if (!pixelsPerKm) return { cx, cy, pixelsPerKm, pins };

  const sin0 = Math.sin(origin.lat * radians);
  const cos0 = Math.abs(origin.lat) === 90 ? 0 : Math.cos(origin.lat * radians);
  // Stable processing and output order across result pagination and map refreshes.
  const sorted = [...venues].sort((a, b) => order(a.id, b.id));
  for (const v of sorted) {
    checkPoint(v);
    const delta = v.lon - origin.lon;
    const lon = (delta > 180 ? delta - 360 : delta < -180 ? delta + 360 : delta) * radians;
    const sin = Math.sin(v.lat * radians);
    const cos = Math.abs(v.lat) === 90 ? 0 : Math.cos(v.lat * radians);
    const east = cos * Math.sin(lon);
    const north = cos0 * sin - sin0 * cos * Math.cos(lon);
    const bearingLength = Math.hypot(east, north);
    const dot = sin0 * sin + cos0 * cos * Math.cos(lon);
    const km = earthKm * Math.atan2(bearingLength, dot);
    if (km > radiusKm + 1e-9) continue; // Allow roundoff at the range boundary.
    const r = Math.min(radius, km * pixelsPerKm);
    // At an exact antipode the bearing is undefined. Use the north edge.
    const x = bearingLength ? cx + r * (east / bearingLength) : cx;
    const y = bearingLength ? cy - r * (north / bearingLength) : cy - r;
    place(pins, { x, y, ids: [v.id] });
  }
  for (const pin of pins) pin.ids.sort(order);
  pins.sort((a, b) => order(a.ids[0]!, b.ids[0]!));
  return { cx, cy, pixelsPerKm, pins };
}
