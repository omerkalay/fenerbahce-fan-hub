const APP_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';

/** Which notification setting each live alert belongs to. */
const LIVE_ALERT_OPTIONS = {
    goal: 'liveGoals',
    disallowed: 'liveGoals',
    kickoff: 'liveMatchEvents',
    halftime: 'liveMatchEvents',
    fulltime: 'liveMatchEvents'
};

const toScore = (value) => {
    const score = Number.parseInt(String(value ?? ''), 10);
    return Number.isInteger(score) && score >= 0 ? score : 0;
};

const isFenerbahceName = (name) => /fenerbah/i.test(String(name || ''));

const scoreLine = (snapshot, score) => (
    `${snapshot.homeName} ${score.home}-${score.away} ${snapshot.awayName}`
);

const lastGoalFor = (events, teamId) => {
    const goals = (Array.isArray(events) ? events : [])
        .filter((event) => event?.isGoal && String(event.team || '') === String(teamId || ''));
    return goals[goals.length - 1] || null;
};

const describeScorer = (goal) => {
    if (!goal?.player) return '';
    const tags = [goal.isPenalty ? 'P' : null, goal.isOwnGoal ? 'K.K' : null].filter(Boolean);
    const suffix = tags.length > 0 ? ` (${tags.join(', ')})` : '';
    return `${goal.player}${suffix}${goal.clock ? ` ${goal.clock}` : ''}`;
};

const finalVerdict = (snapshot, score) => {
    const fenerbahceSide = isFenerbahceName(snapshot.homeName) ? 'home'
        : isFenerbahceName(snapshot.awayName) ? 'away' : null;
    if (!fenerbahceSide) return '';
    const own = score[fenerbahceSide];
    const other = score[fenerbahceSide === 'home' ? 'away' : 'home'];
    if (own > other) return ' · Kazandık! 💛💙';
    if (own === other) return ' · Berabere';
    return '';
};

/**
 * Compares the stored live state of a match with the latest ESPN snapshot and
 * returns the alerts to send: goals, goals taken back (VAR), kickoff, half
 * time and full time. The first snapshot of a match only records a baseline,
 * so a late start never replays old goals.
 */
const planLiveAlerts = ({ previous, snapshot, now }) => {
    const score = { home: toScore(snapshot.homeScore), away: toScore(snapshot.awayScore) };
    const isHalftime = snapshot.statusName === 'STATUS_HALFTIME';
    const phase = {
        kickoff: snapshot.matchState === 'in' || snapshot.matchState === 'post',
        halftime: isHalftime || snapshot.matchState === 'post' || Number(snapshot.period) >= 2,
        fulltime: snapshot.matchState === 'post'
    };

    if (!previous || !previous.score) {
        return {
            changed: true,
            alerts: [],
            state: { score, phases: phase, startedAt: now, updatedAt: now }
        };
    }

    const phases = { ...previous.phases };
    const prevScore = { home: toScore(previous.score.home), away: toScore(previous.score.away) };
    const alerts = [];
    const line = scoreLine(snapshot, score);

    if (phase.kickoff && !phases.kickoff) {
        phases.kickoff = true;
        if (snapshot.matchState === 'in') {
            alerts.push({ kind: 'kickoff', title: '🟢 Maç başladı', body: `${snapshot.homeName} - ${snapshot.awayName}` });
        }
    }

    for (const side of ['home', 'away']) {
        const teamName = side === 'home' ? snapshot.homeName : snapshot.awayName;
        const teamId = side === 'home' ? snapshot.homeId : snapshot.awayId;
        if (score[side] > prevScore[side]) {
            const scorer = describeScorer(lastGoalFor(snapshot.events, teamId));
            alerts.push({
                kind: 'goal',
                side,
                title: isFenerbahceName(teamName) ? '⚽ GOOOL! Fenerbahçe' : `⚽ Gol: ${teamName}`,
                body: scorer ? `${line} · ${scorer}` : line
            });
        } else if (score[side] < prevScore[side]) {
            alerts.push({
                kind: 'disallowed',
                side,
                title: '❌ Gol iptal edildi',
                body: `${teamName} golü geçersiz sayıldı · ${line}`
            });
        }
    }

    if (isHalftime && !phases.halftime) {
        alerts.push({ kind: 'halftime', title: '⏸️ Devre arası', body: line });
    }
    phases.halftime = Boolean(phases.halftime || phase.halftime);

    if (phase.fulltime && !phases.fulltime) {
        phases.fulltime = true;
        alerts.push({ kind: 'fulltime', title: '🏁 Maç sonu', body: `${line}${finalVerdict(snapshot, score)}` });
    }

    const scoreChanged = score.home !== prevScore.home || score.away !== prevScore.away;
    const phasesChanged = ['kickoff', 'halftime', 'fulltime'].some((key) => Boolean(phases[key]) !== Boolean(previous.phases?.[key]));
    return {
        changed: scoreChanged || phasesChanged,
        alerts,
        state: { ...previous, score, phases, updatedAt: now }
    };
};

/** Builds the data-only FCM payload the service worker shows. */
const buildLiveAlertData = (alert, matchId) => ({
    title: alert.title,
    body: alert.body,
    url: APP_URL,
    type: `live-${alert.kind}`,
    matchId: String(matchId)
});

module.exports = {
    LIVE_ALERT_OPTIONS,
    buildLiveAlertData,
    planLiveAlerts
};
