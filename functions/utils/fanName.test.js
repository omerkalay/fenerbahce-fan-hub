import { expect, it } from 'vitest';
import { toNumberedName } from '../../src/utils/fanName';

const { toPublicName } = await import('./fanName.js');

it('gives a nameless fan the same number in the tables and in the account menu', () => {
    for (const uid of ['ornek-1', 'ornek-2', 'Zx9'.repeat(9)]) {
        expect(toNumberedName(uid)).toBe(toPublicName('', uid));
    }
});
