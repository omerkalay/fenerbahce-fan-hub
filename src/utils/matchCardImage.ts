import uclArtwork from '../assets/ucl-phone.webp';
import { skinForCompetition, type MatchSkin } from '../theme/matchSkin';
import {
    CARD_PAD as PAD, CARD_WIDTH as WIDTH, MUTED, SOFT, WHITE, YELLOW,
    circle, drawFace, drawFooter, drawTopLine, initialsOf, loadCardFonts, loadPicture, loadSiteLogo, paintCard, setFont, write,
    type Context, type Picture
} from './cardCanvas';
import { drawNightGround } from './matchCardNight';
import type { MatchCardData, MatchCardPlayer, MatchCardPrediction, MatchCardTeam } from './matchCard';

/**
 * Draws the full-time card on a canvas. A canvas gives the same picture in every
 * browser; Safari often leaves images out when a page element is turned into one.
 */
const FULL_HEIGHT = 1350;
const LINE = 'rgba(255,255,255,0.12)';
const GREEN = '#6ee7b7';
const RED = '#ef4444';

interface CardImages {
    home: Picture;
    away: Picture;
    player: Picture;
    site: Picture;
}

const wrap = (context: Context, parts: string[], separator: string, maxWidth: number): string[] => (
    parts.reduce<string[]>((lines, part) => {
        const last = lines[lines.length - 1];
        const joined = last == null ? part : `${last}${separator}${part}`;
        if (last != null && context.measureText(joined).width > maxWidth) return [...lines, part];
        return [...lines.slice(0, -1), joined];
    }, [])
);

const hairline = (context: Context, y: number, from = PAD, to = WIDTH - PAD) => {
    context.fillStyle = LINE;
    context.fillRect(from, y, to - from, 2);
};

const drawCrest = (context: Context, picture: Picture, name: string, x: number, y: number, size: number) => {
    if (!picture) {
        write(context, initialsOf(name), x, y + size * 0.14, { size: size * 0.4, weight: 800, color: SOFT, align: 'center' });
        return;
    }
    const scale = size / Math.max(picture.naturalWidth, picture.naturalHeight);
    const width = picture.naturalWidth * scale;
    const height = picture.naturalHeight * scale;
    context.drawImage(picture, x - width / 2, y - height / 2, width, height);
};

/** The site's goal ball, on its own 24-unit grid. */
const drawBall = (context: Context, x: number, y: number, size: number) => {
    context.save();
    context.translate(x - size / 2, y - size / 2);
    context.scale(size / 24, size / 24);
    context.strokeStyle = YELLOW;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = 1.6;
    circle(context, 12, 12, 9);
    context.stroke();
    context.lineWidth = 1.25;
    context.stroke(new Path2D('M12 8l2.8 2-1.1 3.1h-3.4L9.2 10 12 8ZM12 8V6.2M9.2 10 7.4 9.1M14.8 10 16.6 9.1M10.3 13.1 8.9 14.9M13.7 13.1 15.1 14.9'));
    context.restore();
};

const drawRedCard = (context: Context, x: number, y: number, size: number) => {
    context.fillStyle = RED;
    context.beginPath();
    context.roundRect(x - size * 0.31, y - size * 0.42, size * 0.62, size * 0.84, size * 0.1);
    context.fill();
};

const splitName = (context: Context, name: string, size: number, maxWidth: number) => {
    setFont(context, size, 700);
    return wrap(context, name.split(' '), ' ', maxWidth).slice(0, 2);
};

/** The icons of a side stand under each other beside the centre. */
const drawScorers = (context: Context, team: MatchCardTeam, side: 'home' | 'away', top: number, step: number) => {
    const size = step * 0.66;
    const direction = side === 'home' ? -1 : 1;
    const iconX = WIDTH / 2 + direction * 44;
    const edge = iconX + direction * (size * 0.5 + 18);
    const maxWidth = WIDTH / 2 - PAD - Math.abs(edge - WIDTH / 2);
    team.rows.forEach((row, index) => {
        const y = top + index * step + size;
        if (row.isRedCard) drawRedCard(context, iconX, y - size * 0.35, size * 1.14);
        else drawBall(context, iconX, y - size * 0.35, size * 1.3);
        const gap = size * 0.3;
        setFont(context, size, 700);
        const nameWidth = context.measureText(row.name).width;
        setFont(context, size, 500);
        const total = nameWidth + gap + context.measureText(row.minute).width;
        const scale = Math.min(1, maxWidth / total);
        const x = side === 'home' ? edge - total * scale : edge;
        const written = write(context, row.name, x, y, { size: size * scale, weight: 700 });
        write(context, row.minute, x + written + gap * scale, y, { size: size * scale, weight: 500, color: MUTED });
    });
};

const PLAYER_ROW = 190;
const PREDICTION_ROW = 160;

const drawPlayerRow = (context: Context, player: MatchCardPlayer, picture: Picture, top: number, height: number) => {
    const middle = top + height / 2;
    drawFace(context, player.name, picture, PAD + 58, middle, 58);
    const right = player.value ? 190 : 0;
    const left = PAD + 148;
    write(context, player.label, left, middle - 26, { size: 28, weight: 500, color: MUTED });
    write(context, player.name, left, middle + 20, { size: 44, weight: 700, maxWidth: WIDTH - PAD - left - right });
    if (player.note) write(context, player.note, left, middle + 58, { size: 28, weight: 500, color: SOFT });
    if (!player.value) return;
    write(context, player.value, WIDTH - PAD, middle + 10, { size: 56, weight: 800, align: 'right' });
    write(context, player.valueNote, WIDTH - PAD, middle + 48, { size: 26, weight: 500, color: MUTED, align: 'right' });
};

/** The predicted score stands where the row above has the player's photo. */
const drawPredictionRow = (context: Context, prediction: MatchCardPrediction, top: number, height: number) => {
    const middle = top + height / 2;
    write(context, prediction.score, PAD + 58, middle + 21, { size: 60, weight: 800, align: 'center', maxWidth: 124 });
    write(context, 'Skor tahminim', PAD + 148, middle - 14, { size: 28, weight: 500, color: MUTED });
    write(context, prediction.result, PAD + 148, middle + 34, { size: 44, weight: 700, color: prediction.result === 'Tutmadı' ? SOFT : GREEN });
};

/** The home screen's match card, larger. */
const drawCard = (context: Context, card: MatchCardData, images: CardImages, height: number, skin: MatchSkin) => {
    // The competition's own lines start in the corner of a European night.
    const isNight = skin !== 'default';
    if (!isNight) drawTopLine(context);

    write(context, card.competition, PAD, 108, { size: 34, weight: 700, color: isNight ? WHITE : SOFT, maxWidth: 560 });
    write(context, card.date, WIDTH - PAD, 108, { size: 30, weight: 500, color: isNight ? WHITE : MUTED, align: 'right' });

    const count = Math.max(card.home.rows.length, card.away.rows.length);
    const step = count > 5 ? 270 / count : 54;
    const scorers = count * step;
    const playerHeight = card.player ? PLAYER_ROW : 0;
    const predictionHeight = card.prediction ? PREDICTION_ROW : 0;
    const footerTop = height - 132;
    const rowsTop = footerTop - playerHeight - predictionHeight;

    // The score block sits in the middle of the room the rows leave.
    const block = 330 + (count ? 40 + scorers : 0);
    const top = 140 + Math.max(0, (rowsTop - 140 - block) / 2);
    const middle = top + 110;
    const columns = [
        { team: card.home, picture: images.home, x: PAD + 150 },
        { team: card.away, picture: images.away, x: WIDTH - PAD - 150 }
    ];
    for (const { team, picture, x } of columns) {
        circle(context, x, middle, 108);
        context.fillStyle = 'rgba(255,255,255,0.05)';
        context.fill();
        context.strokeStyle = LINE;
        context.lineWidth = 2;
        context.stroke();
        drawCrest(context, picture, team.name, x, middle, 156);
        splitName(context, team.name, 38, 310).forEach((part, index) => (
            write(context, part, x, middle + 164 + index * 44, { size: 38, weight: 700, align: 'center', maxWidth: 310 })
        ));
    }
    write(context, card.home.score, WIDTH / 2 - 42, middle + 66, { size: 190, weight: 800, align: 'right', maxWidth: 170 });
    write(context, card.away.score, WIDTH / 2 + 42, middle + 66, { size: 190, weight: 800, maxWidth: 170 });
    context.fillStyle = '#475569';
    context.fillRect(WIDTH / 2 - 20, middle - 4, 40, 9);
    write(context, card.ending, WIDTH / 2, middle + 130, { size: 32, weight: 600, color: card.decidedOnPenalties ? WHITE : MUTED, align: 'center', maxWidth: 250 });

    if (count) {
        const scorersTop = top + 330 + 40;
        drawScorers(context, card.home, 'home', scorersTop, step);
        drawScorers(context, card.away, 'away', scorersTop, step);
    }

    if (card.player) {
        hairline(context, rowsTop);
        drawPlayerRow(context, card.player, images.player, rowsTop, playerHeight);
    }
    if (card.prediction) {
        hairline(context, rowsTop + playerHeight);
        drawPredictionRow(context, card.prediction, rowsTop + playerHeight, predictionHeight);
    }
    hairline(context, footerTop);
    drawFooter(context, images.site, footerTop + 66, isNight ? SOFT : MUTED);
};

export const drawMatchCard = async (card: MatchCardData): Promise<Blob> => {
    const fonts = loadCardFonts();
    const skin = skinForCompetition(card.competition);
    const [home, away, player, site, artwork] = await Promise.all([
        loadPicture(card.home.logo),
        loadPicture(card.away.logo),
        loadPicture(card.player?.photo ?? null),
        loadSiteLogo(),
        loadPicture(skin === 'ucl-night' ? uclArtwork : null)
    ]);
    await fonts;
    // Without a player or a prediction the card gets shorter instead of leaving a hole.
    const height = FULL_HEIGHT - (card.player ? 0 : PLAYER_ROW) - (card.prediction ? 0 : PREDICTION_ROW);
    return paintCard(height, (context) => {
        if (skin !== 'default') drawNightGround(context, skin, artwork, WIDTH, height);
        drawCard(context, card, { home, away, player, site }, height, skin);
    });
};
