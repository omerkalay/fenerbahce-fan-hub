/** Detects the picture type from its first bytes; a declared type is never trusted. */
const detectImageType = (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (buffer.toString('latin1', 0, 4) === 'GIF8') return 'image/gif';
    if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
    return null;
};

/** Decodes an uploaded data URL into a checked picture, or returns null. */
const parseImageDataUrl = (value, maxBytes) => {
    if (typeof value !== 'string' || value.length > maxBytes * 1.4 + 100) return null;
    const match = value.match(/^data:image\/[a-z+]+;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match) return null;
    const buffer = Buffer.from(match[1], 'base64');
    const contentType = detectImageType(buffer);
    return contentType && buffer.length <= maxBytes ? { contentType, buffer } : null;
};

const toImageDataUrl = ({ contentType, buffer }) => `data:${contentType};base64,${buffer.toString('base64')}`;

module.exports = { detectImageType, parseImageDataUrl, toImageDataUrl };
