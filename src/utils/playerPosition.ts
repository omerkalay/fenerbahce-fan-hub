import type { Player } from '../types';

const ROLES: Record<string, string> = {
    GK: 'Kaleci',
    CB: 'Stoper',
    RB: 'Sağ bek',
    LB: 'Sol bek',
    FB: 'Bek',
    DM: 'Ön libero',
    CM: 'Orta saha',
    AM: 'On numara',
    RW: 'Sağ kanat',
    LW: 'Sol kanat',
    W: 'Kanat',
    ST: 'Santrfor'
};

const GENERAL_POSITIONS: Record<string, string> = { G: 'Kaleci', D: 'Defans', M: 'Orta saha', F: 'Forvet' };

/** The player's position in Turkish: the real role when known, otherwise the squad list's general one. */
export const describePosition = ({ role, position }: Pick<Player, 'role' | 'position'>): string | null => (
    (role && ROLES[role]) || GENERAL_POSITIONS[position] || null
);
