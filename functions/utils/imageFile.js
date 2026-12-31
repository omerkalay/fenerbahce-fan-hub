/** The picture type the first bytes of a file stand for; null for anything else. */
const detectImageType = (buffer) => {
    const text = (from, to) => buffer.toString('latin1', from, to);
    if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
    if (text(0, 3) === '\xff\xd8\xff') return 'image/jpeg';
    if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
    if (/^ftypavi[fs]$/.test(text(4, 12))) return 'image/avif';
    if (/^GIF8[79]a$/.test(text(0, 6))) return 'image/gif';
    return null;
};

/** The body of an answer; null when it is larger than allowed. */
const readLimitedBody = async (response, maxBytes) => {
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body || []) {
        size += chunk.length;
        // Leaving the loop also ends the download.
        if (size > maxBytes) return null;
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
};

module.exports = { detectImageType, readLimitedBody };
