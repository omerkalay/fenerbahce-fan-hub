import { describe, expect, it } from 'vitest';
import imageFile from './imageFile.js';

const { detectImageType, readLimitedBody } = imageFile;

describe('image files', () => {
    it('knows pictures by their first bytes', () => {
        expect(detectImageType(Buffer.from('89504e470d0a1a0a0000', 'hex'))).toBe('image/png');
        expect(detectImageType(Buffer.from('ffd8ffe000', 'hex'))).toBe('image/jpeg');
        expect(detectImageType(Buffer.from('RIFF1234WEBPVP8 '))).toBe('image/webp');
        expect(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
        expect(detectImageType(Buffer.alloc(0))).toBeNull();
    });

    it('gives up on a body that is too large', async () => {
        expect((await readLimitedBody(new Response('12345'), 5)).toString()).toBe('12345');
        expect(await readLimitedBody(new Response('123456'), 5)).toBeNull();
    });
});
