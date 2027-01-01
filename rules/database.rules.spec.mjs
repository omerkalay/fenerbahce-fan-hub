import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import { get, ref, set } from 'firebase/database';

const projectId = 'demo-fb-hub-rules';
let testEnvironment;

before(async () => {
  const rules = await readFile(new URL('../database.rules.json', import.meta.url), 'utf8');
  testEnvironment = await initializeTestEnvironment({
    projectId,
    database: { rules }
  });
});

beforeEach(async () => {
  await testEnvironment.clearDatabase();
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const database = context.database();
    await set(ref(database), {
      cache: {
        nextMatch: { id: 'match-1' },
        matchLineups: {
          '401888314': { matchId: '401888314', lineups: { home: {}, away: {} } }
        }
      },
      admin: {
        playerStatus: { player1: { status: 'injured' } },
        startingXI: { publishedAt: 123, starters: [] }
      },
      match_polls: {
        'match-1': {
          votes: { home: 2, draw: 1, away: 0 },
          users: { 'uid-a': { vote: 'home' }, 'uid-b': { vote: 'draw' } }
        }
      },
      notifications: {
        'uid-a': { fcmToken: 'token-a' },
        'uid-b': { fcmToken: 'token-b' }
      },
      ops: {
        adminSettings: { lineups: { autoPublishLineups: false, autoPushLineups: false } },
        adminDrafts: { 'uid-admin': { '401888314': { formation: '4-2-3-1' } } }
      },
      motm: {
        current: '700001',
        matches: {
          '700001': {
            ballot: { matchId: '700001', candidates: [{ key: '9', name: 'Striker Nine' }] },
            ballotState: { votes: { 9: 1 }, users: { 'uid-a': '9' } },
            result: { winnerKey: '9', totalVotes: 1 }
          }
        },
        awards: { 2026: { 'striker-nine': { name: 'Striker Nine', count: 1 } } },
        results: { '700001': { winnerKey: '9', winnerName: 'Striker Nine' } }
      },
      predictions: {
        latest: '700001',
        matches: {
          '700001': {
            meta: { matchId: '700001', kickoffAt: 1 },
            count: 1,
            entries: { 'uid-a': { fenerbahce: 2, opponent: 1, name: 'A' } },
            result: { fenerbahce: 2, opponent: 1 },
            distribution: { total: 1, fenerbahce: 1, draw: 0, opponent: 0 }
          }
        },
        leaderboard: { 2026: { 'uid-a': { name: 'A', points: 3 } } },
        monthly: { '2026-12': { 'uid-a': { name: 'A', points: 3 } } },
        history: { 'uid-a': { '700001': { fenerbahce: 2, opponent: 1, points: 3 } } },
        xi: {
          latest: '700001',
          matches: {
            '700001': {
              meta: { matchId: '700001' },
              count: 1,
              entries: { 'uid-a': { players: [{ id: 1, name: 'A' }] } },
              result: { predictions: 1 }
            }
          }
        },
        xiLeaderboard: { 2026: { 'uid-a': { name: 'A', points: 8 } } },
        xiMonthly: { '2026-12': { 'uid-a': { name: 'A', points: 8 } } },
        xiHistory: { 'uid-a': { '700001': { correct: 8, points: 8 } } }
      },
      shares: {
        items: { 'share-1': { id: 'share-1', kind: 'image', expiresAt: 2 } },
        images: { 'share-1': { contentType: 'image/jpeg', body: 'AAAA' } },
        reactions: { 'share-1': { counts: { laugh: 1 }, users: { 'uid-a': 'laugh' } } }
      },
      fanPolls: {
        items: { 'poll-1': { id: 'poll-1', closesAt: 2 } },
        ballots: { 'poll-1': { votes: { o1: 1 }, users: { 'uid-a': 'o1' } } }
      },
      matchReactions: {
        '700001': {
          items: { 'item-1': { reaction: 'goal', name: 'A', at: 1 } },
          senders: { 'uid-a': { count: 1, lastAt: 1 } }
        }
      },
      notificationFeed: {
        items: { 'poll-1': { id: 'poll-1', kind: 'poll', at: 1 } },
        memberItems: { 'share-1': { id: 'share-1', kind: 'share', at: 1 } }
      },
      playerArchive: { 1: { id: 1, name: 'Former Player' } },
      liveAlerts: { '700001': { score: { home: 1, away: 0 } } },
      users: {
        'uid-a': { displayName: 'A' },
        'uid-b': { displayName: 'B' }
      }
    });
  });
});

after(async () => {
  await testEnvironment?.cleanup();
});

test('public sports cache and published player statuses are readable but not writable', async () => {
  const database = testEnvironment.unauthenticatedContext().database();
  const userDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const adminDatabase = testEnvironment.authenticatedContext('uid-admin', { admin: true }).database();
  await assertSucceeds(get(ref(database, 'cache/nextMatch')));
  await assertSucceeds(get(ref(database, 'cache/matchLineups/401888314')));
  await assertSucceeds(get(ref(database, 'admin/playerStatus')));
  await assertFails(set(ref(database, 'cache/nextMatch'), { id: 'attacker' }));
  await assertFails(set(ref(database, 'admin/playerStatus/player1'), { status: 'fit' }));
  await assertFails(set(ref(userDatabase, 'admin/playerStatus/player1'), { status: 'fit' }));
  await assertFails(set(ref(adminDatabase, 'admin/playerStatus/player1'), { status: 'fit' }));
});

test('shares are readable for signed-in fans only, own reactions stay private and nothing is client writable', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();
  const adminDatabase = testEnvironment.authenticatedContext('uid-admin', { admin: true }).database();

  await assertFails(get(ref(publicDatabase, 'shares/items')));
  await assertFails(get(ref(publicDatabase, 'shares/items/share-1')));
  await assertFails(get(ref(publicDatabase, 'shares/reactions/share-1/counts')));
  await assertSucceeds(get(ref(otherDatabase, 'shares/items')));
  await assertSucceeds(get(ref(otherDatabase, 'shares/reactions/share-1/counts')));
  await assertFails(get(ref(otherDatabase, 'shares/images/share-1')));
  await assertFails(get(ref(publicDatabase, 'shares/images/share-1')));
  await assertSucceeds(get(ref(ownDatabase, 'shares/reactions/share-1/users/uid-a')));
  await assertFails(get(ref(otherDatabase, 'shares/reactions/share-1/users/uid-a')));
  await assertFails(set(ref(adminDatabase, 'shares/items/share-2'), { id: 'share-2' }));
  await assertFails(set(ref(ownDatabase, 'shares/reactions/share-1/users/uid-a'), 'fire'));
});

test('fan polls and totals are readable, votes stay private and nothing is client writable', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();
  const adminDatabase = testEnvironment.authenticatedContext('uid-admin', { admin: true }).database();

  await assertSucceeds(get(ref(publicDatabase, 'fanPolls/items')));
  await assertSucceeds(get(ref(publicDatabase, 'fanPolls/ballots/poll-1/votes')));
  await assertFails(get(ref(publicDatabase, 'fanPolls/ballots/poll-1/users')));
  await assertSucceeds(get(ref(ownDatabase, 'fanPolls/ballots/poll-1/users/uid-a')));
  await assertFails(get(ref(otherDatabase, 'fanPolls/ballots/poll-1/users/uid-a')));
  await assertFails(set(ref(adminDatabase, 'fanPolls/items/poll-2'), { id: 'poll-2' }));
  await assertFails(set(ref(ownDatabase, 'fanPolls/ballots/poll-1/users/uid-a'), 'o2'));
});

test('the notification list is readable by everyone, share rows by signed-in fans, and never client writable', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownDatabase = testEnvironment.authenticatedContext('uid-a').database();

  await assertSucceeds(get(ref(publicDatabase, 'notificationFeed/items')));
  await assertFails(get(ref(publicDatabase, 'notificationFeed')));
  await assertFails(get(ref(publicDatabase, 'notificationFeed/memberItems')));
  await assertSucceeds(get(ref(ownDatabase, 'notificationFeed/memberItems')));
  await assertFails(set(ref(ownDatabase, 'notificationFeed/memberItems/share-1'), null));
  await assertFails(set(ref(ownDatabase, 'notificationFeed/items/poll-1'), null));
  await assertFails(set(ref(ownDatabase, 'notificationFeed/items/item-2'), { id: 'item-2', kind: 'goal', at: 2 }));
});

test('match reactions are readable, senders stay private and nothing is client writable', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownDatabase = testEnvironment.authenticatedContext('uid-a').database();

  await assertSucceeds(get(ref(publicDatabase, 'matchReactions/700001/items')));
  await assertFails(get(ref(publicDatabase, 'matchReactions/700001/senders')));
  await assertFails(get(ref(ownDatabase, 'matchReactions/700001/senders/uid-a')));
  await assertFails(set(ref(ownDatabase, 'matchReactions/700001/items/item-2'), { reaction: 'goal', name: 'A', at: 2 }));
  await assertFails(set(ref(ownDatabase, 'matchReactions/700001/senders/uid-a'), null));
});

test('legacy Starting XI path is closed to public, user and admin clients', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const userDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const adminDatabase = testEnvironment.authenticatedContext('uid-admin', { admin: true }).database();

  await assertFails(get(ref(publicDatabase, 'admin/startingXI')));
  await assertFails(get(ref(userDatabase, 'admin/startingXI')));
  await assertFails(get(ref(adminDatabase, 'admin/startingXI')));
  await assertFails(set(ref(publicDatabase, 'admin/startingXI/publishedAt'), 999));
  await assertFails(set(ref(userDatabase, 'admin/startingXI/publishedAt'), 999));
  await assertFails(set(ref(adminDatabase, 'admin/startingXI/publishedAt'), 999));
});

test('private operations state is inaccessible even to a client with an admin claim', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const adminClientDatabase = testEnvironment.authenticatedContext('uid-admin', { admin: true }).database();

  await assertFails(get(ref(publicDatabase, 'ops/adminSettings')));
  await assertFails(get(ref(adminClientDatabase, 'ops/adminSettings')));
  await assertFails(set(ref(adminClientDatabase, 'ops/adminSettings/lineups/autoPushLineups'), true));
  await assertFails(set(ref(adminClientDatabase, 'cache/matchLineups/401888314'), { attacker: true }));
  await assertFails(get(ref(adminClientDatabase, 'ops/playerStatus')));
  await assertFails(set(ref(adminClientDatabase, 'ops/playerStatus/drafts/uid-admin'), { attacker: true }));
});

test('poll totals are public while individual votes are owner-only and server-written', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownerDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();

  await assertSucceeds(get(ref(publicDatabase, 'match_polls/match-1/votes')));
  await assertFails(get(ref(publicDatabase, 'match_polls/match-1/users/uid-a')));
  await assertSucceeds(get(ref(ownerDatabase, 'match_polls/match-1/users/uid-a')));
  await assertFails(get(ref(otherDatabase, 'match_polls/match-1/users/uid-a')));
  await assertFails(set(ref(ownerDatabase, 'match_polls/match-1/users/uid-a'), { vote: 'away' }));
});

test('notification records are readable only by their owner and never client-writable', async () => {
  const ownerDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();
  const publicDatabase = testEnvironment.unauthenticatedContext().database();

  const ownSnapshot = await assertSucceeds(get(ref(ownerDatabase, 'notifications/uid-a')));
  assert.equal(ownSnapshot.val().fcmToken, 'token-a');
  await assertFails(get(ref(otherDatabase, 'notifications/uid-a')));
  await assertFails(get(ref(publicDatabase, 'notifications/uid-a')));
  await assertFails(set(ref(ownerDatabase, 'notifications/uid-a/fcmToken'), 'replacement'));
});

test('user profiles remain isolated by authenticated uid', async () => {
  const ownerDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();

  await assertSucceeds(get(ref(ownerDatabase, 'users/uid-a')));
  await assertFails(set(ref(ownerDatabase, 'users/uid-a/displayName'), 'Updated'));
  await assertFails(get(ref(otherDatabase, 'users/uid-a')));
  await assertFails(set(ref(otherDatabase, 'users/uid-a/displayName'), 'Attacker'));
});

test('man of the match ballots and totals are public while votes are owner-only and server-written', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownerDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();

  await assertSucceeds(get(ref(publicDatabase, 'motm/current')));
  await assertSucceeds(get(ref(publicDatabase, 'motm/matches/700001/ballot')));
  await assertSucceeds(get(ref(publicDatabase, 'motm/matches/700001/ballotState/votes')));
  await assertFails(get(ref(publicDatabase, 'motm/matches/700001/ballotState/users/uid-a')));
  await assertSucceeds(get(ref(ownerDatabase, 'motm/matches/700001/ballotState/users/uid-a')));
  await assertFails(get(ref(otherDatabase, 'motm/matches/700001/ballotState/users/uid-a')));
  await assertFails(set(ref(ownerDatabase, 'motm/matches/700001/ballotState/users/uid-a'), '7'));
  await assertFails(set(ref(ownerDatabase, 'motm/matches/700001/ballotState/votes/9'), 99));
  await assertFails(set(ref(ownerDatabase, 'motm/current'), 'other'));
  await assertSucceeds(get(ref(publicDatabase, 'motm/matches/700001/result')));
  await assertSucceeds(get(ref(publicDatabase, 'motm/awards/2026')));
  await assertFails(set(ref(ownerDatabase, 'motm/awards/2026/striker-nine/count'), 99));
  await assertFails(set(ref(ownerDatabase, 'motm/matches/700001/result/winnerKey'), '7'));
  await assertSucceeds(get(ref(publicDatabase, 'motm/results')));
  await assertFails(set(ref(ownerDatabase, 'motm/results/700001/winnerKey'), '7'));
});

test('score predictions are owner-only while results and the leaderboard are public and server-written', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownerDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();

  await assertSucceeds(get(ref(publicDatabase, 'predictions/latest')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/matches/700001/meta')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/matches/700001/count')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/matches/700001/result')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/leaderboard/2026')));
  await assertFails(get(ref(publicDatabase, 'predictions/standings')));
  await assertFails(get(ref(ownerDatabase, 'predictions/standings/leaderboard/2026/uid-a')));
  await assertFails(get(ref(publicDatabase, 'predictions/matches/700001/entries/uid-a')));
  await assertSucceeds(get(ref(ownerDatabase, 'predictions/matches/700001/entries/uid-a')));
  await assertFails(get(ref(otherDatabase, 'predictions/matches/700001/entries/uid-a')));
  await assertFails(set(ref(ownerDatabase, 'predictions/matches/700001/entries/uid-a'), { fenerbahce: 9, opponent: 0 }));
  await assertFails(set(ref(ownerDatabase, 'predictions/leaderboard/2026/uid-a/points'), 99));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/matches/700001/distribution')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/monthly/2026-12')));
  await assertFails(set(ref(ownerDatabase, 'predictions/monthly/2026-12/uid-a/points'), 99));
  await assertFails(get(ref(publicDatabase, 'predictions/history/uid-a')));
  await assertSucceeds(get(ref(ownerDatabase, 'predictions/history/uid-a')));
  await assertFails(get(ref(otherDatabase, 'predictions/history/uid-a')));
  await assertFails(set(ref(ownerDatabase, 'predictions/history/uid-a/700001/points'), 9));
  await assertFails(get(ref(publicDatabase, 'liveAlerts/700001')));
  await assertFails(get(ref(ownerDatabase, 'liveAlerts/700001')));
});

test('season-end place predictions keep entries and history private', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownerDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();
  const round = 'predictions/rank/2026/rounds/winter';

  await assertSucceeds(get(ref(publicDatabase, `${round}/count`)));
  await assertSucceeds(get(ref(publicDatabase, `${round}/distribution`)));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/rank/2026/result')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/rankLeaderboard/2026')));
  await assertFails(get(ref(publicDatabase, `${round}/entries`)));
  await assertSucceeds(get(ref(ownerDatabase, `${round}/entries/uid-a`)));
  await assertFails(get(ref(otherDatabase, `${round}/entries/uid-a`)));
  await assertSucceeds(get(ref(ownerDatabase, 'predictions/rankHistory/uid-a')));
  await assertFails(get(ref(otherDatabase, 'predictions/rankHistory/uid-a')));
  await assertFails(set(ref(ownerDatabase, `${round}/entries/uid-a`), { rank: 1 }));
  await assertFails(set(ref(ownerDatabase, 'predictions/rankLeaderboard/2026/uid-a/points'), 99));
});

test('starting XI predictions keep entries and history private and tables public', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownerDatabase = testEnvironment.authenticatedContext('uid-a').database();
  const otherDatabase = testEnvironment.authenticatedContext('uid-b').database();

  await assertSucceeds(get(ref(publicDatabase, 'predictions/xi/latest')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/xi/matches/700001/meta')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/xi/matches/700001/count')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/xi/matches/700001/result')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/xiLeaderboard/2026')));
  await assertSucceeds(get(ref(publicDatabase, 'predictions/xiMonthly/2026-12')));
  await assertFails(get(ref(publicDatabase, 'predictions/xi/matches/700001/entries/uid-a')));
  await assertSucceeds(get(ref(ownerDatabase, 'predictions/xi/matches/700001/entries/uid-a')));
  await assertFails(get(ref(otherDatabase, 'predictions/xi/matches/700001/entries/uid-a')));
  await assertSucceeds(get(ref(ownerDatabase, 'predictions/xiHistory/uid-a')));
  await assertFails(get(ref(otherDatabase, 'predictions/xiHistory/uid-a')));
  await assertFails(set(ref(ownerDatabase, 'predictions/xi/matches/700001/entries/uid-a/points'), 99));
  await assertFails(set(ref(ownerDatabase, 'predictions/xiLeaderboard/2026/uid-a/points'), 99));
  await assertSucceeds(get(ref(publicDatabase, 'playerArchive')));
  await assertFails(set(ref(ownerDatabase, 'playerArchive/1/name'), 'X'));
});

test('fan numbers stay closed, also to the fan they belong to', async () => {
  const publicDatabase = testEnvironment.unauthenticatedContext().database();
  const ownerDatabase = testEnvironment.authenticatedContext('uid-a').database();

  await assertFails(get(ref(publicDatabase, 'fanNumbers')));
  await assertFails(get(ref(ownerDatabase, 'fanNumbers')));
  await assertFails(get(ref(ownerDatabase, 'fanNumbers/uid-a')));
  await assertFails(set(ref(ownerDatabase, 'fanNumbers/uid-a'), 1907));
});
