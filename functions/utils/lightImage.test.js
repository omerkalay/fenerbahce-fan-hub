import { expect, it } from 'vitest';
import sharp from 'sharp';
import { lightenImage } from './lightImage.js';

const noise = () => sharp({ create: { width: 150, height: 150, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 128, sigma: 20 } } }).png().toBuffer();

it('turns a heavy PNG into a smaller WebP of the same size', async () => {
    const buffer = await noise();
    const light = await lightenImage({ contentType: 'image/png', source: 'x', buffer });
    expect(light).toMatchObject({ contentType: 'image/webp', source: 'x' });
    expect(light.buffer.length).toBeLessThan(buffer.length);
    expect(await sharp(light.buffer).metadata()).toMatchObject({ format: 'webp', width: 150, height: 150 });
});

it('leaves small, WebP and unreadable pictures as they are', async () => {
    for (const image of [
        { contentType: 'image/png', buffer: Buffer.alloc(3000) },
        { contentType: 'image/webp', buffer: Buffer.alloc(30_000) },
        { contentType: 'image/png', buffer: Buffer.alloc(30_000) },
    ]) expect(await lightenImage(image)).toBe(image);
});
