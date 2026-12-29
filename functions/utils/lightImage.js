/** The source sends most pictures as small WebP files, and a few as PNG files about eight times as heavy. */
const HEAVY_BYTES = 10 * 1024;
const WEBP_QUALITY = 85;

const isHeavyImage = (contentType, bytes) => /^image\/(png|jpeg)/.test(contentType || '') && bytes > HEAVY_BYTES;

/** The same picture at the same size as WebP; the original when that fails or saves nothing. */
const lightenImage = async (image) => {
    if (!isHeavyImage(image.contentType, image.buffer.length)) return image;
    try {
        // Loaded only here, so answering a request never waits for it.
        const sharp = require('sharp');
        const buffer = await sharp(image.buffer).webp({ quality: WEBP_QUALITY }).toBuffer();
        return buffer.length < image.buffer.length ? { ...image, contentType: 'image/webp', buffer } : image;
    } catch (error) {
        console.warn('Picture could not be made lighter:', error.message);
        return image;
    }
};

module.exports = { isHeavyImage, lightenImage };
