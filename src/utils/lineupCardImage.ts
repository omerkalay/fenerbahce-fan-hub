import { formations } from '../data/formations';
import type { FormationName, PitchPlayers } from '../types';
import {
    CARD_PAD, CARD_WIDTH, MUTED, YELLOW,
    circle, drawFace, drawFooter, drawTopLine, loadCardFonts, loadPicture, loadSiteLogo, paintCard, write,
    type Context, type Picture
} from './cardCanvas';

/** The Kadro Kur picture, in the look of the shared match card. */
const HEIGHT = 1350;
const PITCH = { x: 40, y: 148, width: CARD_WIDTH - 80, height: 1056 };
const FACE = 58;
/** Room between the touchline and the edge of the grass. */
const INSET = 14;
/** The striker's and the keeper's rows; everyone else stands between them as on the screen. */
const TOP_ROW = { slot: 15, y: PITCH.y + 108 };
const KEEPER_ROW = { slot: 93, y: PITCH.y + PITCH.height - 108 };

/** The Kadro Kur pitch, on its own 68 by 105 metre grid. */
const drawPitch = (context: Context) => {
    const { x, y, width, height } = PITCH;
    context.save();
    context.beginPath();
    context.roundRect(x, y, width, height, 36);
    context.clip();
    const grass = context.createLinearGradient(0, y, 0, y + height);
    grass.addColorStop(0, '#1a472a');
    grass.addColorStop(0.5, '#166534');
    grass.addColorStop(1, '#1a472a');
    context.fillStyle = grass;
    context.fillRect(x, y, width, height);

    const scale = width / 68;
    const left = x + INSET;
    const right = x + width - INSET;
    const top = y + INSET;
    const bottom = y + height - INSET;
    const centre = x + width / 2;
    context.strokeStyle = 'rgba(255,255,255,0.28)';
    context.lineWidth = 4;
    context.strokeRect(left, top, right - left, bottom - top);
    context.beginPath();
    context.moveTo(left, y + height / 2);
    context.lineTo(right, y + height / 2);
    context.stroke();
    circle(context, centre, y + height / 2, 9.15 * scale);
    context.stroke();
    for (const [line, direction] of [[top, 1], [bottom, -1]]) {
        for (const [boxWidth, depth] of [[40.32, 13], [18.32, 4.5]]) {
            context.strokeRect(centre - (boxWidth / 2) * scale, line, boxWidth * scale, direction * depth * scale);
        }
        // Only the part of the circle outside the box, as on a real pitch.
        const spread = Math.acos(4.4 / 9.15);
        const middle = direction * Math.PI / 2;
        context.beginPath();
        context.arc(centre, line + direction * 8.6 * scale, 9.15 * scale, middle - spread, middle + spread);
        context.stroke();
    }
    context.restore();
};

const drawPlayer = (context: Context, name: string, picture: Picture, x: number, y: number) => {
    const face = y - 20;
    drawFace(context, name, picture, x, face, FACE);
    circle(context, x, face, FACE);
    context.strokeStyle = YELLOW;
    context.lineWidth = 5;
    context.stroke();
    const room = 2 * Math.min(x - PITCH.x, PITCH.x + PITCH.width - x) - 12;
    const style = { size: 32, weight: 700, align: 'center', maxWidth: Math.min(208, room) } as const;
    const surname = name.split(' ').pop() ?? name;
    // A dark edge instead of a box keeps the name readable on the pitch lines.
    context.save();
    context.shadowColor = 'rgba(4,20,10,0.9)';
    context.shadowBlur = 10;
    write(context, surname, x, face + FACE + 38, style);
    context.restore();
    write(context, surname, x, face + FACE + 38, style);
};

const drawEmptySlot = (context: Context, x: number, y: number) => {
    circle(context, x, y - 20, FACE - 14);
    context.fillStyle = 'rgba(255,255,255,0.05)';
    context.fill();
    context.save();
    context.setLineDash([12, 10]);
    context.strokeStyle = 'rgba(255,255,255,0.3)';
    context.lineWidth = 3;
    context.stroke();
    context.restore();
};

export const drawLineupCard = async (formation: FormationName, players: PitchPlayers): Promise<Blob> => {
    const slots = Object.entries(formations[formation]);
    const [site, pictures] = await Promise.all([
        loadSiteLogo(),
        Promise.all(slots.map(([slot]) => loadPicture(players[slot]?.photo ?? null))),
        loadCardFonts()
    ]);
    return paintCard(HEIGHT, (context) => {
        drawTopLine(context);
        write(context, 'Fenerbahçe kadrom', CARD_PAD, 98, { size: 46, weight: 700 });
        write(context, formation.replace(' Diamond', ''), CARD_WIDTH - CARD_PAD, 98, { size: 46, weight: 700, color: YELLOW, align: 'right' });
        drawPitch(context);
        slots.forEach(([slot, position], index) => {
            const player = players[slot];
            const x = PITCH.x + (parseFloat(position.left) / 100) * PITCH.width;
            const share = (parseFloat(position.top) - TOP_ROW.slot) / (KEEPER_ROW.slot - TOP_ROW.slot);
            const y = TOP_ROW.y + share * (KEEPER_ROW.y - TOP_ROW.y);
            if (player) drawPlayer(context, player.name, pictures[index], x, y);
            else drawEmptySlot(context, x, y);
        });
        drawFooter(context, site, PITCH.y + PITCH.height + 73, MUTED);
    });
};
