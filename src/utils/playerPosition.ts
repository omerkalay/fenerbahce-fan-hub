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

// Roles that fit each place on the pitch, by slot name without its number. The first one names the place.
const SLOT_ROLES: Record<string, readonly string[]> = {
    GK: ['GK'],
    CB: ['CB'],
    LB: ['LB', 'FB'],
    LWB: ['LB', 'FB'],
    RB: ['RB', 'FB'],
    RWB: ['RB', 'FB'],
    CDM: ['DM', 'CM'],
    CM: ['CM', 'DM'],
    CAM: ['AM'],
    LM: ['LW', 'W'],
    LAM: ['LW', 'W'],
    LW: ['LW', 'W'],
    RM: ['RW', 'W'],
    RAM: ['RW', 'W'],
    RW: ['RW', 'W'],
    ST: ['ST']
};

const rolesForSlot = (slot: string): readonly string[] => SLOT_ROLES[slot.replace(/\d+$/, '')] ?? [];

/** The Turkish name of a place on the pitch, such as "Sağ kanat" for RAM. */
export const describeSlot = (slot: string): string | null => ROLES[rolesForSlot(slot)[0]] ?? null;

/** Whether the player really plays in this place. Players without a known role fit only in goal. */
export const fitsSlot = ({ role, position }: Pick<Player, 'role' | 'position'>, slot: string): boolean => (
    rolesForSlot(slot).includes(role || (position === 'G' ? 'GK' : ''))
);

const ROLE_GROUPS: readonly (readonly string[])[] = [['GK'], ['CB'], ['RB', 'LB', 'FB'], ['DM', 'CM'], ['AM', 'RW', 'LW', 'W', 'ST']];

/** Whether two players do a similar job. The squad list's general position decides while a real role is missing. */
export const playsSimilarPosition = (left: Pick<Player, 'role' | 'position'>, right: Pick<Player, 'role' | 'position'>): boolean => {
    if (!left.role || !right.role) return left.position === right.position;
    return ROLE_GROUPS.some((group) => group.includes(left.role!) && group.includes(right.role!));
};

const LIST_GROUPS: readonly { title: string; roles: readonly string[]; position: string }[] = [
    { title: 'Kaleci', roles: ['GK'], position: 'G' },
    { title: 'Defans', roles: ['CB', 'RB', 'LB', 'FB'], position: 'D' },
    { title: 'Orta saha', roles: ['DM', 'CM', 'AM'], position: 'M' },
    { title: 'Forvet', roles: ['RW', 'LW', 'W', 'ST'], position: 'F' }
];

/** The players from goal to attack. The squad list's general position decides while a real role is missing. */
export const groupByPosition = <T extends Pick<Player, 'role' | 'position'>>(players: T[]): Array<{ title: string; players: T[] }> => (
    LIST_GROUPS
        .map(({ title, roles, position }) => ({
            title,
            players: players.filter((player) => (player.role ? roles.includes(player.role) : player.position === position))
        }))
        .filter((group) => group.players.length > 0)
);

/** Whether two places on the pitch ask for the same job, such as RB and RWB. */
export const isSameJob = (left: string, right: string): boolean => {
    const roles = rolesForSlot(right);
    return rolesForSlot(left).some((role) => roles.includes(role));
};
