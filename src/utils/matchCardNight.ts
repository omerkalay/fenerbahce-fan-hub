import { CUP_NIGHT_BOX, CUP_NIGHT_LINES } from '../theme/cupNightLines';
import type { MatchSkin } from '../theme/matchSkin';

/** The home screen's European night grounds, drawn for the shared match card. */
type NightSkin = Exclude<MatchSkin, 'default'>;
type Context = CanvasRenderingContext2D;

/** The same colours as the match skins in index.css. */
const CUP_COLOURS = {
    'cup-europa': { line: '255,106,19', soft: '255,178,122' },
    'cup-conference': { line: '31,210,103', soft: '154,242,185' }
};

const fillWith = (context: Context, fill: CanvasGradient, width: number, height: number) => {
    context.fillStyle = fill;
    context.fillRect(0, 0, width, height);
};

/** Darkest behind the score and the names, more open towards the edges. */
const drawVeil = (context: Context, colour: string, [centre, middle, edge]: [number, number, number], width: number, height: number) => {
    const veil = context.createRadialGradient(width / 2, height * 0.42, 0, width / 2, height * 0.42, height * 0.72);
    veil.addColorStop(0, `rgba(${colour},${centre})`);
    veil.addColorStop(0.55, `rgba(${colour},${middle})`);
    veil.addColorStop(1, `rgba(${colour},${edge})`);
    fillWith(context, veil, width, height);
};

const drawChampionsLeague = (context: Context, artwork: HTMLImageElement | null, width: number, height: number) => {
    const ground = context.createLinearGradient(0, 0, 0, height);
    ground.addColorStop(0, '#0f2a9c');
    ground.addColorStop(0.55, '#0a1c6b');
    ground.addColorStop(1, '#061046');
    fillWith(context, ground, width, height);
    if (!artwork) return;

    const scale = Math.max(width / artwork.naturalWidth, height / artwork.naturalHeight);
    context.globalAlpha = 0.85;
    context.drawImage(artwork, width - artwork.naturalWidth * scale, 0, artwork.naturalWidth * scale, artwork.naturalHeight * scale);
    context.globalAlpha = 1;
    drawVeil(context, '4,10,52', [0.86, 0.76, 0.6], width, height);
};

/** Arcs around the top right corner of whatever the context is turned to. */
const drawArcs = (context: Context, width: number, { line, soft }: { line: string; soft: string }) => {
    const scale = (width * 1.15) / CUP_NIGHT_BOX;
    const sweep = context.createLinearGradient(width - CUP_NIGHT_BOX * scale, 0, width, CUP_NIGHT_BOX * scale);
    sweep.addColorStop(0, `rgba(${line},0)`);
    sweep.addColorStop(0.35, `rgb(${line})`);
    sweep.addColorStop(0.6, `rgb(${soft})`);
    sweep.addColorStop(1, `rgba(${line},0)`);
    const stroke = (radius: number, style: string | CanvasGradient, lineWidth: number, opacity: number) => {
        context.beginPath();
        context.arc(width, 0, radius * scale, Math.PI / 2, Math.PI);
        context.strokeStyle = style;
        context.lineWidth = lineWidth;
        context.globalAlpha = opacity;
        context.stroke();
    };
    for (const { radius, coloured, tone } of CUP_NIGHT_LINES) {
        if (!coloured) {
            stroke(radius, `rgb(${soft})`, 2, tone * 0.7);
            continue;
        }
        // Safari has no canvas blur, so the glow is a few wide, faint strokes.
        for (const glow of [40, 26, 14]) stroke(radius, sweep, glow, 0.05);
        stroke(radius, sweep, 4, 0.8);
    }
};

const drawCup = (context: Context, skin: keyof typeof CUP_COLOURS, width: number, height: number) => {
    const colours = CUP_COLOURS[skin];
    context.fillStyle = '#070f33';
    context.fillRect(0, 0, width, height);
    context.save();
    drawArcs(context, width, colours);
    context.translate(width, height);
    context.rotate(Math.PI);
    drawArcs(context, width, colours);
    context.restore();

    drawVeil(context, '5,11,38', [0.86, 0.6, 0.1], width, height);
    for (const [x, y] of [[width, 0], [0, height]]) {
        const pool = context.createRadialGradient(x, y, 0, x, y, width * 0.7);
        pool.addColorStop(0, `rgba(${colours.line},0.14)`);
        pool.addColorStop(1, `rgba(${colours.line},0)`);
        fillWith(context, pool, width, height);
    }
};

export const drawNightGround = (context: Context, skin: NightSkin, artwork: HTMLImageElement | null, width: number, height: number) => {
    if (skin === 'ucl-night') drawChampionsLeague(context, artwork, width, height);
    else drawCup(context, skin, width, height);
};
