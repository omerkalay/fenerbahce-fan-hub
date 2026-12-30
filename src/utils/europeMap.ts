/** The frame of src/assets/europe-map.svg, a Mercator cut of Natural Earth's countries. */
export const EUROPE_MAP = { width: 350, height: 286 };
const FRAME = { west: -10.5, east: 41, north: 61.5, south: 34.2 };
/** Places outside the frame are drawn this far inside its edge. */
const EDGE = 6;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + toRadians(lat) / 2));
const scale = EUROPE_MAP.width / toRadians(FRAME.east - FRAME.west);
const clamp = (value: number, size: number) => Math.min(size - EDGE, Math.max(EDGE, value));

export const toMapPoint = ({ lat, lon }: { lat: number; lon: number }): { x: number; y: number } => ({
    x: clamp(toRadians(lon - FRAME.west) * scale, EUROPE_MAP.width),
    y: clamp((mercator(FRAME.north) - mercator(lat)) * scale, EUROPE_MAP.height)
});
