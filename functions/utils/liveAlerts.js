const APP_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';

/** Which notification setting each live alert belongs to. */
const LIVE_ALERT_OPTIONS = {
    goal: 'liveGoals',
    disallowed: 'liveGoals',
    kickoff: 'liveMatchEvents',
    halftime: 'liveMatchEvents',
    redcard: 'redCards',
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

/**
 * The goals since the last look, in order and each with the score it made. Null
 * when the list does not fit the score or the new goals are not its last ones.
 */
const listNewGoals = (snapshot, previous, score) => {
    const running = { home: 0, away: 0 };
    const goals = (Array.isArray(snapshot.events) ? snapshot.events : []).filter((event) => event?.isGoal).map((goal) => {
        const side = String(goal.team || '') === String(snapshot.homeId || '') ? 'home' : 'away';
        running[side] += 1;
        return { goal, side, score: { ...running }, isNew: running[side] > previous[side] };
    });
    if (running.home !== score.home || running.away !== score.away) return null;
    const first = goals.findIndex(({ isNew }) => isNew);
    const added = first < 0 ? [] : goals.slice(first);
    return added.every(({ isNew }) => isNew) ? added : null;
};

/** The newest goal of a team. Null while the list is behind the score, or it would name the scorer of an older goal. */
const lastGoalFor = (events, teamId, goalCount) => {
    const goals = (Array.isArray(events) ? events : [])
        .filter((event) => event?.isGoal && String(event.team || '') === String(teamId || ''));
    return goals.length < goalCount ? null : goals[goals.length - 1] || null;
};

const redCardsOf = (events, teamId) => (Array.isArray(events) ? events : [])
    .filter((event) => event?.isRedCard && String(event.team || '') === String(teamId || ''));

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
    // The second leg of a tie can be won or lost and still go to penalties.
    if (snapshot.shootout) {
        const { [fenerbahceSide]: ownKicks, [fenerbahceSide === 'home' ? 'away' : 'home']: otherKicks } = snapshot.shootout;
        return ` · Penaltılar ${snapshot.shootout.home}-${snapshot.shootout.away}${ownKicks > otherKicks ? ', kazandık! 💛💙' : ''}`;
    }
    // Without the kicks the level score alone would read as a draw.
    if (snapshot.endedOnPenalties) {
        return snapshot.winner === fenerbahceSide ? ' · Penaltılarla kazandık! 💛💙' : ' · Maç penaltılarla bitti';
    }
    if (own > other) return ' · Kazandık! 💛💙';
    if (own === other) return ' · Berabere';
    return '';
};

/** Who won the shootout and how, null without one. */
const readShootoutEnd = ({ shootout, endedOnPenalties, winner }) => {
    if (shootout) return { winner: shootout.home > shootout.away ? 'home' : 'away', kicks: `${shootout.home}-${shootout.away}` };
    return endedOnPenalties && winner ? { winner, kicks: '' } : null;
};

/**
 * Compares the stored live state of a match with the latest ESPN snapshot and
 * returns the alerts to send: goals, goals taken back (VAR), red cards,
 * kickoff, half time and full time. The first snapshot of a match only records a baseline,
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

    const redCards = {
        home: redCardsOf(snapshot.events, snapshot.homeId),
        away: redCardsOf(snapshot.events, snapshot.awayId)
    };
    const reds = { home: redCards.home.length, away: redCards.away.length };

    if (!previous || !previous.score) {
        return {
            changed: true,
            alerts: [],
            state: { score, reds, phases: phase, startedAt: now, updatedAt: now }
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

    const announceGoal = (side, goal, goalLine) => {
        const teamName = side === 'home' ? snapshot.homeName : snapshot.awayName;
        const scorer = describeScorer(goal);
        alerts.push({
            kind: 'goal',
            side,
            title: isFenerbahceName(teamName) ? '⚽ GOOOL! Fenerbahçe' : `⚽ Gol: ${teamName}`,
            body: scorer ? `${goalLine} · ${scorer}` : goalLine
        });
    };
    // Cup matches are only looked at every few minutes, so several goals can come at once.
    const newGoals = listNewGoals(snapshot, prevScore, score);
    for (const goal of newGoals || []) announceGoal(goal.side, goal.goal, scoreLine(snapshot, goal.score));
    for (const side of ['home', 'away']) {
        const teamName = side === 'home' ? snapshot.homeName : snapshot.awayName;
        const teamId = side === 'home' ? snapshot.homeId : snapshot.awayId;
        if (score[side] > prevScore[side]) {
            if (!newGoals) announceGoal(side, lastGoalFor(snapshot.events, teamId, score[side]), line);
        } else if (score[side] < prevScore[side]) {
            alerts.push({
                kind: 'disallowed',
                side,
                title: '❌ Gol iptal edildi',
                body: `${teamName} golü geçersiz sayıldı · ${line}`
            });
        }
    }

    // The highest count is kept, so a card that drops out of the feed for a minute is not sent twice.
    const prevReds = previous.reds || reds;
    for (const side of ['home', 'away']) {
        if (reds[side] > prevReds[side]) {
            const teamName = side === 'home' ? snapshot.homeName : snapshot.awayName;
            const { player, clock } = redCards[side].at(-1);
            alerts.push({
                kind: 'redcard',
                side,
                title: `Kırmızı kart: ${teamName}`,
                body: player ? `${player} atıldı${clock ? `, ${clock}` : ''}. ${line}` : line
            });
        }
        reds[side] = Math.max(reds[side], prevReds[side]);
    }

    if (isHalftime && !phases.halftime) {
        alerts.push({ kind: 'halftime', title: '⏸️ Devre arası', body: line });
    }
    phases.halftime = Boolean(phases.halftime || phase.halftime);

    // An answer that lost the kicks does not take back who won.
    const shootoutEnd = (phase.fulltime && readShootoutEnd(snapshot)) || previous.shootoutEnd || null;
    const isOtherWinner = Boolean(previous.shootoutEnd) && shootoutEnd.winner !== previous.shootoutEnd.winner;
    const isOtherShootout = shootoutEnd?.winner !== previous.shootoutEnd?.winner || shootoutEnd?.kicks !== previous.shootoutEnd?.kicks;
    if (phase.fulltime && !phases.fulltime) {
        phases.fulltime = true;
        alerts.push({ kind: 'fulltime', title: '🏁 Maç sonu', body: `${line}${finalVerdict(snapshot, score)}` });
    } else if (phase.fulltime && isOtherWinner) {
        alerts.push({ kind: 'fulltime', title: '🏁 Maç sonu', body: `Sonuç düzeltildi. ${line}${finalVerdict(snapshot, score)}` });
    } else if (phase.fulltime && (score.home !== prevScore.home || score.away !== prevScore.away || isOtherShootout)) {
        // The goal push tells the news; only the final score in the "Bildirimler" list is put right.
        alerts.push({ kind: 'fulltime', title: '🏁 Maç sonu', body: `${line}${finalVerdict(snapshot, score)}`, isListOnly: true });
    }

    const scoreChanged = score.home !== prevScore.home || score.away !== prevScore.away;
    const phasesChanged = ['kickoff', 'halftime', 'fulltime'].some((key) => Boolean(phases[key]) !== Boolean(previous.phases?.[key]));
    const redsChanged = !previous.reds || reds.home !== prevReds.home || reds.away !== prevReds.away;
    return {
        changed: scoreChanged || phasesChanged || redsChanged || isOtherShootout,
        alerts,
        state: { ...previous, score, reds, phases, ...(shootoutEnd ? { shootoutEnd } : {}), updatedAt: now }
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
