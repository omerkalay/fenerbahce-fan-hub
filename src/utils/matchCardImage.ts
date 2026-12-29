import uclArtwork from '../assets/ucl-phone.webp';
import { skinForCompetition, type MatchSkin } from '../theme/matchSkin';
import { drawNightGround } from './matchCardNight';
import type { MatchCardData, MatchCardPlayer, MatchCardPrediction, MatchCardTeam } from './matchCard';

/**
 * Draws the full-time card on a canvas. A canvas gives the same picture in every
 * browser; Safari often leaves images out when a page element is turned into one.
 */
const WIDTH = 1080;
const FULL_HEIGHT = 1350;
const PAD = 72;
const SITE_ADDRESS = 'omerkalay.com/fenerbahce-fan-hub';

const NAVY = '#040919';
const WHITE = '#ffffff';
const SOFT = '#cbd5e1';
const MUTED = '#94a3b8';
const LINE = 'rgba(255,255,255,0.12)';
const YELLOW = '#facc15';
const GREEN = '#6ee7b7';
const RED = '#ef4444';

type Context = CanvasRenderingContext2D;
type Picture = HTMLImageElement | null;

interface CardImages {
    home: Picture;
    away: Picture;
    player: Picture;
    site: Picture;
}

interface TextStyle {
    size: number;
    weight?: number;
    color?: string;
    align?: CanvasTextAlign;
    maxWidth?: number;
}

const loadPicture = (src: string | null): Promise<Picture> => new Promise((resolve) => {
    if (!src) {
        resolve(null);
        return;
    }
    const image = new Image();
    const timer = window.setTimeout(() => resolve(null), 6_000);
    const finish = (result: Picture) => {
        window.clearTimeout(timer);
        resolve(result);
    };
    // Without CORS the canvas could not be turned into a file.
    image.crossOrigin = 'anonymous';
    image.onload = () => finish(image);
    image.onerror = () => finish(null);
    image.src = src;
});

const setFont = (context: Context, size: number, weight: number) => {
    context.font = `${weight} ${size}px Outfit, sans-serif`;
};

/** Writes one line and returns its width; a long text shrinks to fit. */
const write = (context: Context, text: string, x: number, y: number, style: TextStyle): number => {
    const { size, weight = 600, color = WHITE, align = 'left', maxWidth = Infinity } = style;
    setFont(context, size, weight);
    const fitted = Math.min(size, (size * maxWidth) / Math.max(1, context.measureText(text).width));
    setFont(context, fitted, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(text, x, y);
    return context.measureText(text).width;
};

const wrap = (context: Context, parts: string[], separator: string, maxWidth: number): string[] => (
    parts.reduce<string[]>((lines, part) => {
        const last = lines[lines.length - 1];
        const joined = last == null ? part : `${last}${separator}${part}`;
        if (last != null && context.measureText(joined).width > maxWidth) return [...lines, part];
        return [...lines.slice(0, -1), joined];
    }, [])
);

const circle = (context: Context, x: number, y: number, radius: number) => {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
};

const hairline = (context: Context, y: number, from = PAD, to = WIDTH - PAD) => {
    context.fillStyle = LINE;
    context.fillRect(from, y, to - from, 2);
};

const initialsOf = (name: string) => name.split(' ').map((part) => part[0]).join('').slice(0, 2).toLocaleUpperCase('tr-TR');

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

const drawFace = (context: Context, player: MatchCardPlayer, picture: Picture, x: number, y: number, radius: number) => {
    context.save();
    circle(context, x, y, radius);
    context.fillStyle = '#1b274b';
    context.fill();
    context.clip();
    if (picture) {
        const scale = (radius * 2) / Math.min(picture.naturalWidth, picture.naturalHeight);
        const width = picture.naturalWidth * scale;
        context.drawImage(picture, x - width / 2, y - radius, width, picture.naturalHeight * scale);
    } else {
        write(context, initialsOf(player.name), x, y + radius * 0.28, { size: radius * 0.8, weight: 800, color: SOFT, align: 'center' });
    }
    context.restore();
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

const drawFooter = (context: Context, images: CardImages, y: number, addressColor: string) => {
    if (images.site) context.drawImage(images.site, PAD - 8, y - 48, 96, 96);
    write(context, 'Fenerbahçe Hub', PAD + 104, y + 12, { size: 34, weight: 700 });
    write(context, SITE_ADDRESS, WIDTH - PAD, y + 11, { size: 27, weight: 500, color: addressColor, align: 'right' });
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
    drawFace(context, player, picture, PAD + 58, middle, 58);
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

const drawTopLine = (context: Context) => {
    const glow = context.createLinearGradient(0, 0, WIDTH, 0);
    glow.addColorStop(0, 'rgba(250,204,21,0)');
    glow.addColorStop(0.5, YELLOW);
    glow.addColorStop(1, 'rgba(250,204,21,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, 8);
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
    drawFooter(context, images, footerTop + 66, isNight ? SOFT : MUTED);
};

export const drawMatchCard = async (card: MatchCardData): Promise<Blob> => {
    // The canvas does not wait for fonts, and Turkish letters come from a second file.
    const fonts = Promise.all([500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 40px Outfit`, 'Fenerbahçe ığşİ')))
        .catch(() => []);
    const skin = skinForCompetition(card.competition);
    const [home, away, player, site, artwork] = await Promise.all([
        loadPicture(card.home.logo),
        loadPicture(card.away.logo),
        loadPicture(card.player?.photo ?? null),
        loadPicture(`${import.meta.env.BASE_URL}pwa-192.png`),
        loadPicture(skin === 'ucl-night' ? uclArtwork : null)
    ]);
    await fonts;
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    // Without a player or a prediction the card gets shorter instead of leaving a hole.
    const height = FULL_HEIGHT - (card.player ? 0 : PLAYER_ROW) - (card.prediction ? 0 : PREDICTION_ROW);
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Kart hazırlanamadı.');
    context.fillStyle = NAVY;
    context.fillRect(0, 0, WIDTH, height);
    if (skin !== 'default') drawNightGround(context, skin, artwork, WIDTH, height);
    drawCard(context, card, { home, away, player, site }, height, skin);
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Kart hazırlanamadı.'))), 'image/png');
    });
};
