import { formatMatchClock } from './matchClock';
import { localizePlayerName } from './playerDisplay';
import { getEventTitle, isVarEvent } from './matchEventText';
import type { MatchEvent } from '../types';

export interface ScorerLine {
    key: string;
    name: string;
    /** The player's whole name as the provider writes it. */
    player: string;
    isOwnGoal: boolean;
    minute: string;
    /** Surname of the player who set the goal up, when the provider knows it. */
    assist: string | null;
    isRedCard: boolean;
    /** The provider left the player out, so the line names the team. */
    isTeam: boolean;
}

const surnameOf = (name: string): string => name.split(' ').pop() || name;

/** One line per goal and red card in the order they happened. */
export const listScorerLines = (events: MatchEvent[], teamId: string, teamName: string): ScorerLine[] => {
    const list = events
        .filter((event) => teamId !== '' && String(event.team ?? '') === teamId && !isVarEvent(event) && (event.isGoal || event.isRedCard))
        .map((event, index): ScorerLine => {
            const isRedCard = !event.isGoal;
            const note = isRedCard ? '' : event.isOwnGoal ? ' (K.K.)' : event.isPenalty ? ' (P)' : '';
            return {
                key: `${event.clock}-${event.player}-${index}`,
                name: event.player ? getEventTitle(event) : teamName,
                player: event.player,
                isOwnGoal: Boolean(event.isOwnGoal),
                minute: `${formatMatchClock(event.clock)}${note}`,
                assist: event.isGoal && event.assist ? surnameOf(localizePlayerName(event.assist)) : null,
                isRedCard,
                isTeam: !event.player
            };
        });
    // Surnames keep the columns to one line each, unless two players share one.
    return list.map((line) => {
        const surname = surnameOf(line.name);
        const isShared = list.some((other) => other.name !== line.name && surnameOf(other.name) === surname);
        return line.isTeam || isShared ? line : { ...line, name: surname };
    });
};

/** For small lists: a player's goals together on one line, without the assists. */
export const mergeScorerLines = (lines: ScorerLine[]): ScorerLine[] => {
    const merged = new Map<string, ScorerLine>();
    for (const line of lines) {
        const key = `${line.isRedCard ? 'red' : 'goal'}-${line.name}`;
        const known = merged.get(key);
        merged.set(key, known ? { ...known, minute: `${known.minute}, ${line.minute}` } : { ...line, key, assist: null });
    }
    return [...merged.values()];
};
