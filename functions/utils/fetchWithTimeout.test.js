import http from 'node:http';
import { expect, it } from 'vitest';
import module from './fetchWithTimeout.js';

it('ends a request whose body stalls after the headers', async () => {
    const server = http.createServer((_req, res) => { res.writeHead(200); res.write('{'); });
    await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    try {
        const response = await module.fetchWithTimeout(`http://127.0.0.1:${server.address().port}`, undefined, 200);
        expect(response.ok).toBe(true);
        await expect(response.json()).rejects.toThrow();
    } finally {
        server.closeAllConnections();
        server.close();
    }
});
