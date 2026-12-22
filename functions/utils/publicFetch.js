const dns = require('node:dns');
const https = require('node:https');
const net = require('node:net');

const REQUEST_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 4;
const USER_AGENT = 'Mozilla/5.0 (compatible; FanHubLinkPreview/1.0)';

const blockedAddresses = new net.BlockList();
[
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
    ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
].forEach(([address, prefix]) => blockedAddresses.addSubnet(address, prefix, 'ipv4'));

const isPublicAddress = (address) => {
    if (net.isIPv4(address)) return !blockedAddresses.check(address, 'ipv4');
    // Global unicast only (2000::/3), without the 6to4 and Teredo ranges that can wrap an IPv4 address.
    return net.isIPv6(address) && /^[23]/i.test(address) && !/^(2002:|2001:0{0,4}:)/i.test(address);
};

/** Accepts only plain https pages on a named host, so a link can't point inside our own network. */
const parsePublicUrl = (value) => {
    let url;
    try {
        url = new URL(String(value || ''));
    } catch {
        return null;
    }
    const hostname = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (hostname.startsWith('[') || net.isIP(hostname) || !hostname.includes('.')) return null;
    if (/\.(internal|local|localhost)\.?$/.test(hostname) || url.href.length > 1000) return null;
    return url;
};

// Checks the address the socket really connects to, so DNS can't change in between.
const publicLookup = (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error);
        if (addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
            return callback(new Error('Address is not public'));
        }
        return options.all
            ? callback(null, addresses)
            : callback(null, addresses[0].address, addresses[0].family);
    });
};

const requestOnce = (url, { accept, maxBytes, allowPartial }) => new Promise((resolve, reject) => {
    const request = https.get(url, {
        lookup: publicLookup,
        headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'tr,en;q=0.7' }
    }, (response) => {
        const chunks = [];
        let size = 0;
        const finish = () => {
            clearTimeout(timer);
            resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) });
        };
        if (response.statusCode >= 300 && response.statusCode < 400) {
            response.destroy();
            finish();
            return;
        }
        response.on('data', (chunk) => {
            chunks.push(chunk);
            size += chunk.length;
            if (size <= maxBytes) return;
            response.destroy();
            if (allowPartial) finish();
            else reject(new Error('Response is too large'));
        });
        response.on('end', finish);
        response.on('error', reject);
    });
    const timer = setTimeout(() => request.destroy(new Error('Request timed out')), REQUEST_TIMEOUT_MS);
    request.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
    });
});

/** Downloads a public https page or picture, checking every redirect the same way. */
const fetchPublic = async (value, { accept = '*/*', maxBytes = 512 * 1024, allowPartial = false } = {}) => {
    let url = parsePublicUrl(value);
    for (let hop = 0; url && hop <= MAX_REDIRECTS; hop += 1) {
        const response = await requestOnce(url, { accept, maxBytes, allowPartial });
        if (response.status >= 300 && response.status < 400 && response.headers.location) {
            url = parsePublicUrl(new URL(response.headers.location, url).href);
            continue;
        }
        if (response.status !== 200) throw new Error(`Unexpected status ${response.status}`);
        return { ...response, url: url.href };
    }
    throw new Error('Address is not allowed');
};

module.exports = { fetchPublic, isPublicAddress, parsePublicUrl };
