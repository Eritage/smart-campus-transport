const EARTH_RADIUS_M = 6371000;
const AVERAGE_CAMPUS_BUS_SPEED_MPS = 6; // ~22 km/h including stops

export type Coordinates = { latitude: number; longitude: number };

/** Haversine distance in metres */
export const distanceInMeters = (a: Coordinates, b: Coordinates) => {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
};

export const etaMinutes = (distanceMeters: number) =>
  Math.max(1, Math.round(distanceMeters / AVERAGE_CAMPUS_BUS_SPEED_MPS / 60));
