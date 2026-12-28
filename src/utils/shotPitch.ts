/** The pitch is drawn in metres, goal at the top, down to just short of halfway. */
export const PITCH = { width: 68, depth: 43, net: 3 };

/** Turns the feed's percentages into a place on the drawn pitch. */
export const toPitch = (x: number, y: number) => ({
    cx: ((100 - y) / 100) * PITCH.width,
    // Long shots from the shooter's own half sit on the lower edge.
    cy: Math.min(((100 - x) / 100) * 105, PITCH.depth - 1.5),
});

/** The spot nearest to a tap; the dots are small and close together. */
export const findNearestSpot = (box: DOMRect, clientX: number, clientY: number, spots: Array<{ x: number; y: number }>): number => {
    const px = ((clientX - box.left) / box.width) * PITCH.width;
    const py = ((clientY - box.top) / box.height) * (PITCH.depth + PITCH.net) - PITCH.net;
    let nearest = -1;
    let shortest = Infinity;
    spots.forEach((spot, index) => {
        const { cx, cy } = toPitch(spot.x, spot.y);
        const distance = Math.hypot(cx - px, cy - py);
        if (distance < shortest) [nearest, shortest] = [index, distance];
    });
    return nearest;
};
