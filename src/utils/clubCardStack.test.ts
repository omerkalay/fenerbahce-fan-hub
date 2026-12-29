import { describe, expect, it } from 'vitest';
import type { ClubCard } from '../contexts/clubCardsContextDef';
import { addCard } from './clubCardStack';

const team: ClubCard = { kind: 'team', teamId: '997' };
const player: ClubCard = { kind: 'player', teamId: '997', name: 'Paul Onuachu', playerId: '1' };

describe('addCard', () => {
    it('puts a new card on top', () => {
        expect(addCard([team], player)).toEqual([team, player]);
    });

    it('goes back to a card that is already open', () => {
        expect(addCard([team, player], { kind: 'team', teamId: '997' })).toEqual([team]);
    });
});
