// @vitest-environment happy-dom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlayerAvailabilitySign } from './PlayerAvailabilityMark';

const banCard = (detail: string) => {
    const { container } = render(<PlayerAvailabilitySign entry={{ status: 'suspended', detail }} />);
    return container.querySelector('[data-ban-card]')?.getAttribute('data-ban-card') ?? null;
};

describe('the sign of a banned player', () => {
    it('shows the card the ban came from, and no card when that is not known', () => {
        expect(banCard('Kırmızı kart cezası')).toBe('red');
        expect(banCard('KIRMIZI KART')).toBe('red');
        expect(banCard('İkinci sarıdan kırmızı')).toBe('red');
        expect(banCard('Lig cezalısı · 4 sarı kart')).toBe('yellow');
        expect(banCard('Disiplin cezası')).toBeNull();
        expect(banCard('')).toBeNull();
    });
});
