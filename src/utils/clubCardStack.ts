import type { ClubCard } from '../contexts/clubCardsContextDef';

export const keyOfCard = (card: ClubCard): string => {
    if (card.kind === 'player') return `player-${card.playerId ?? `${card.teamId}-${card.name}`}`;
    if (card.kind === 'squad') return `squad-${card.teamId}`;
    if (card.kind === 'meetings') return `meetings-${card.opponent.id}`;
    if (card.kind === 'opponent') return `opponent-${card.matchDate}`;
    return `team-${card.teamId}`;
};

/** A card that is already open comes back to the top instead of opening twice. */
export const addCard = (open: ClubCard[], card: ClubCard): ClubCard[] => {
    const index = open.findIndex((other) => keyOfCard(other) === keyOfCard(card));
    return index === -1 ? [...open, card] : open.slice(0, index + 1);
};
