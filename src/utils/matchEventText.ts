import { localizePlayerName } from './playerDisplay';
import type { MatchEvent } from '../types';

export const isVarEvent = (event: MatchEvent): boolean => /\bvar\b|video assistant/i.test(String(event.type || ''));

const localizeVarDecision = (event: MatchEvent): string => {
    const value = `${event.type || ''} ${event.player || ''}`.toLocaleLowerCase('tr-TR');
    if (/disallow|cancel|iptal|no goal/.test(value)) return 'Gol kararı iptal edildi';
    if (/confirm|awarded|onay/.test(value)) return 'Gol kararı onaylandı';
    if (/penalty|penalt/.test(value)) return 'Penaltı kararı incelendi';
    return 'Pozisyon incelendi';
};

export const getEventTitle = (event: MatchEvent, fallbackTeamName = ''): string => {
    if (isVarEvent(event)) return event.player || 'VAR incelemesi';
    const playerName = localizePlayerName(event.player || '');
    if (playerName) return playerName;
    if (event.isYellowCard || event.isRedCard) return fallbackTeamName;
    return event.type || 'Maç olayı';
};

export const getEventDetail = (event: MatchEvent): string => {
    if (isVarEvent(event)) return localizeVarDecision(event);
    if (event.isGoal) {
        const suffixes: string[] = [];
        if (event.isPenalty) suffixes.push('Penaltı');
        if (event.isOwnGoal) suffixes.push('Kendi kalesine');
        if (event.assist) suffixes.push(`Asist: ${localizePlayerName(event.assist)}`);
        return suffixes.length > 0 ? suffixes.join(' · ') : 'Gol';
    }
    if (event.isSubstitution) {
        return event.playerOut ? localizePlayerName(event.playerOut) : 'Oyuncu değişikliği';
    }
    if (event.isRedCard || event.isYellowCard) return '';
    return event.type || 'Maç olayı';
};

export const getAccessibleEventDetail = (event: MatchEvent): string => {
    if (event.isRedCard) return 'Kırmızı kart';
    if (event.isYellowCard) return 'Sarı kart';
    return getEventDetail(event);
};

/**
 * The score after each goal, by event index. Providers can miss a goal or file
 * an own goal under the other side, so the tally only counts when it ends on
 * the real score; otherwise the map is empty.
 */
export const buildRunningScores = (
    events: MatchEvent[],
    homeTeamId: string | number | undefined,
    awayTeamId: string | number | undefined,
    finalScore: { home?: string | number; away?: string | number }
): Map<number, string> => {
    const scores = new Map<number, string>();
    let home = 0;
    let away = 0;
    events.forEach((event, index) => {
        if (!event.isGoal || isVarEvent(event)) return;
        const team = String(event.team ?? '');
        if (team !== '' && team === String(homeTeamId ?? '')) home += 1;
        else if (team !== '' && team === String(awayTeamId ?? '')) away += 1;
        else return;
        scores.set(index, `${home}-${away}`);
    });
    return home === Number(finalScore.home) && away === Number(finalScore.away) ? scores : new Map();
};
