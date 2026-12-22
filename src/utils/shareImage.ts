const MAX_IMAGE_EDGE = 1440;
const MAX_IMAGE_LENGTH = 900_000;
const THUMB_EDGE = 144;

const loadImage = (file: File): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
    };
    image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Bu görsel açılamadı. Başka bir görsel dene.'));
    };
    image.src = url;
});

const createCanvas = (width: number, height: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Görsel hazırlanamadı.');
    // JPEG has no transparency; keep see-through stickers on white.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return { canvas, context };
};

/**
 * Shrinks a photo in the browser before upload. Redrawing it also drops the
 * file's metadata, so a phone photo's location never leaves the device.
 */
export const prepareShareImage = async (file: File): Promise<{ image: string; thumb: string }> => {
    const source = await loadImage(file);
    const { naturalWidth: width, naturalHeight: height } = source;
    if (!width || !height) throw new Error('Bu görsel açılamadı. Başka bir görsel dene.');

    let scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
    let image = '';
    for (const quality of [0.84, 0.74, 0.64, 0.54, 0.44]) {
        const { canvas, context } = createCanvas(width * scale, height * scale);
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
        image = canvas.toDataURL('image/jpeg', quality);
        if (image.length <= MAX_IMAGE_LENGTH) break;
        scale *= 0.85;
    }
    if (image.length > MAX_IMAGE_LENGTH) throw new Error('Görsel çok büyük. Daha küçük bir görsel dene.');

    const side = Math.min(width, height);
    const { canvas, context } = createCanvas(THUMB_EDGE, THUMB_EDGE);
    context.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, THUMB_EDGE, THUMB_EDGE);
    return { image, thumb: canvas.toDataURL('image/jpeg', 0.72) };
};
