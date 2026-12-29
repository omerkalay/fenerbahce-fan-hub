/** Arcs of the Europa and Conference League night, on a 700-unit square around its top right corner. */
export const CUP_NIGHT_BOX = 700;

const COLOURED = new Set([5, 6, 9, 14, 15, 19]);

/** Uneven gaps and tones, because evenly spaced lines read as a grid. */
export const CUP_NIGHT_LINES = Array.from({ length: 26 }, (_, index) => ({
    radius: 300 + index * 11 + (index % 3) * 4,
    coloured: COLOURED.has(index),
    tone: 0.1 + ((index * 7) % 5) * 0.045,
}));
