import { formatMatchClock } from './matchClock';
import { getEventTitle, isVarEvent } from './matchEventText';
import type { MatchEvent } from '../types';

export interface ScorerLine {
    key: string;
    name: string;
    /** The player's whole name as the provider writes it. */
    player: string;
    isOwnGoal: boolean;
    minutes: string[];
    isRedCard: boolean;
    /** The provider left the player out, so the line names the team. */
    isTeam: boolean;
}

const surnameOf = (name: string): string => name.split(' ').pop() || name;

/** One line per player with every goal minute together, red cards after the goals. */
export const listScorerLines = (events: MatchEvent[], teamId: string, teamName: string): ScorerLine[] => {
    const lines = new Map<string, ScorerLine>();
    const teamEvents = events.filter((event) => teamId !== '' && String(event.team ?? '') === teamId && !isVarEvent(event));
    for (const isRedCard of [false, true]) {
        for (const event of teamEvents) {
            if (isRedCard ? !event.isRedCard : !event.isGoal) continue;
            const name = event.player ? getEventTitle(event) : teamName;
            const note = event.isOwnGoal ? ' (K.K.)' : event.isPenalty ? ' (P)' : '';
            const key = `${isRedCard ? 'red' : 'goal'}-${name}`;
            const line = lines.get(key) ?? { key, name, player: event.player, isOwnGoal: Boolean(event.isOwnGoal), minutes: [], isRedCard, isTeam: !event.player };
            line.minutes.push(`${formatMatchClock(event.clock)}${isRedCard ? '' : note}`);
            lines.set(key, line);
        }
    }
    const list = [...lines.values()];
    // Surnames keep the columns to one line each, unless two players share one.
    return list.map((line) => {
        const surname = surnameOf(line.name);
        const isShared = list.some((other) => other.name !== line.name && surnameOf(other.name) === surname);
        return line.isTeam || isShared ? line : { ...line, name: surname };
    });
};
