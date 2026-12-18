#!/usr/bin/env node
/**
 * Checks whether the SofaScore RapidAPI returns player ratings for
 * Fenerbahçe's most recent finished match. Never prints the key.
 *
 * Key lookup order: RAPIDAPI_KEY env var, local env files
 * (functions/.secret.local, functions/.env*, .env*), then
 * `firebase functions:secrets:access RAPIDAPI_KEY`.
 *
 * Usage: node scripts/check-sofascore-ratings.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const KEY_NAMES = ['RAPIDAPI_KEY', 'VITE_RAPIDAPI_KEY', 'RAPID_API_KEY'];

const readKeyFromFile = (file) => {
    if (!existsSync(file)) return null;
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*)\s*$/);
        if (match && KEY_NAMES.includes(match[1])) {
            const value = match[2].replace(/^['"]|['"]$/g, '').trim();
            if (value) return value;
        }
    }
    return null;
};

const findKey = () => {
    for (const name of KEY_NAMES) {
        if (process.env[name]) return { key: process.env[name], source: `env ${name}` };
    }

    const candidates = [];
    for (const dir of ['functions', '.']) {
        const absolute = join(root, dir);
        if (!existsSync(absolute)) continue;
        for (const entry of readdirSync(absolute)) {
            if (entry === '.secret.local' || entry.startsWith('.env')) candidates.push(join(dir, entry));
        }
    }
    for (const file of candidates) {
        const key = readKeyFromFile(join(root, file));
        if (key) return { key, source: file };
    }

    try {
        const key = execFileSync('npx', ['--yes', 'firebase-tools', 'functions:secrets:access', 'RAPIDAPI_KEY', '--project', 'fb-hub-ed9de'], {
            cwd: root,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
            shell: process.platform === 'win32'
        }).trim().split(/\r?\n/).pop();
        if (key) return { key, source: 'firebase functions:secrets:access' };
    } catch {
        // Firebase CLI not logged in or secret not accessible.
    }
    return null;
};

const found = findKey();
if (!found) {
    console.error('RapidAPI key not found in env, local env files, or Firebase secrets.');
    console.error('If you use the Firebase CLI, run `npx firebase-tools login` once and try again.');
    process.exit(1);
}
console.log(`Using RapidAPI key from: ${found.source}`);

const host = 'sofascore.p.rapidapi.com';
const headers = { 'x-rapidapi-key': found.key, 'x-rapidapi-host': host };
const call = async (path) => {
    const response = await fetch(`https://${host}/${path}`, { headers });
    const remaining = response.headers.get('x-ratelimit-requests-remaining') ?? '?';
    const limit = response.headers.get('x-ratelimit-requests-limit') ?? '?';
    console.log(`${path} -> HTTP ${response.status} (quota left ${remaining}/${limit})`);
    if (!response.ok) throw new Error(`Request failed with HTTP ${response.status}`);
    return response.json();
};

const { events = [] } = await call('teams/get-last-matches?teamId=3052&pageIndex=0');
const match = [...events].reverse().find((event) => event?.status?.type === 'finished');
if (!match) throw new Error('No finished match found');
console.log(`Match ${match.id}: ${match.homeTeam.name} ${match.homeScore?.current}-${match.awayScore?.current} ${match.awayTeam.name}`);

const lineups = await call(`matches/get-lineups?matchId=${match.id}`);
const side = match.homeTeam.id === 3052 ? 'home' : 'away';
const players = lineups?.[side]?.players || [];
const rated = players.filter((entry) => Number(entry?.statistics?.rating) > 0);
console.log(`Fenerbahçe players: ${players.length}, with rating: ${rated.length}`);
for (const entry of players) {
    const shirt = String(entry.shirtNumber ?? entry.jerseyNumber ?? '?').padStart(3);
    console.log(`${shirt} ${String(entry.player?.name || '?').padEnd(28)} rating=${entry.statistics?.rating ?? '-'}`);
}
console.log(rated.length > 0 ? 'RESULT: ratings available' : 'RESULT: no ratings in this response');
