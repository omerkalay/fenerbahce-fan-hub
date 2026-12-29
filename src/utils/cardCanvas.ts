/** Shared pieces of the pictures fans send to each other: the match card and the Kadro Kur card. */
export const CARD_WIDTH = 1080;
export const CARD_PAD = 72;
const SITE_ADDRESS = 'omerkalay.com/fenerbahce-fan-hub';

export const NAVY = '#040919';
export const WHITE = '#ffffff';
export const SOFT = '#cbd5e1';
export const MUTED = '#94a3b8';
export const YELLOW = '#facc15';

export type Context = CanvasRenderingContext2D;
export type Picture = HTMLImageElement | null;

interface TextStyle {
    size: number;
    weight?: number;
    color?: string;
    align?: CanvasTextAlign;
    maxWidth?: number;
}

export const loadPicture = (src: string | null): Promise<Picture> => new Promise((resolve) => {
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

/** The fbhub logo of the footer. */
export const loadSiteLogo = () => loadPicture(`${import.meta.env.BASE_URL}pwa-192.png`);

/** The canvas does not wait for fonts, and Turkish letters come from a second file. */
export const loadCardFonts = (): Promise<unknown> => (
    Promise.all([500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 40px Outfit`, 'Fenerbahçe ığşİ')))
        .catch(() => [])
);

/** Paints on a fresh navy card and returns it as a PNG file. */
export const paintCard = (height: number, paint: (context: Context) => void): Promise<Blob> => new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = CARD_WIDTH;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Kart hazırlanamadı.');
    context.fillStyle = NAVY;
    context.fillRect(0, 0, CARD_WIDTH, height);
    paint(context);
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Kart hazırlanamadı.'))), 'image/png');
});

export const setFont = (context: Context, size: number, weight: number) => {
    context.font = `${weight} ${size}px Outfit, sans-serif`;
};

/** Writes one line and returns its width; a long text shrinks to fit. */
export const write = (context: Context, text: string, x: number, y: number, style: TextStyle): number => {
    const { size, weight = 600, color = WHITE, align = 'left', maxWidth = Infinity } = style;
    setFont(context, size, weight);
    const fitted = Math.min(size, (size * maxWidth) / Math.max(1, context.measureText(text).width));
    setFont(context, fitted, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(text, x, y);
    return context.measureText(text).width;
};

export const circle = (context: Context, x: number, y: number, radius: number) => {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
};

export const initialsOf = (name: string) => name.split(' ').map((part) => part[0]).join('').slice(0, 2).toLocaleUpperCase('tr-TR');

export const drawFace = (context: Context, name: string, picture: Picture, x: number, y: number, radius: number) => {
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
        write(context, initialsOf(name), x, y + radius * 0.28, { size: radius * 0.8, weight: 800, color: SOFT, align: 'center' });
    }
    context.restore();
};

export const drawFooter = (context: Context, site: Picture, y: number, addressColor: string) => {
    if (site) context.drawImage(site, CARD_PAD - 8, y - 48, 96, 96);
    write(context, 'Fenerbahçe Hub', CARD_PAD + 104, y + 12, { size: 34, weight: 700 });
    write(context, SITE_ADDRESS, CARD_WIDTH - CARD_PAD, y + 11, { size: 27, weight: 500, color: addressColor, align: 'right' });
};

export const drawTopLine = (context: Context) => {
    const glow = context.createLinearGradient(0, 0, CARD_WIDTH, 0);
    glow.addColorStop(0, 'rgba(250,204,21,0)');
    glow.addColorStop(0.5, YELLOW);
    glow.addColorStop(1, 'rgba(250,204,21,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, CARD_WIDTH, 8);
};
