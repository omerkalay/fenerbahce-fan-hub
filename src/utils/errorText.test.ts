import { expect, it } from 'vitest';
import { errorText } from './errorText';

it('never shows the browser\'s own words for a lost connection', () => {
    expect(errorText(new TypeError('Failed to fetch'), 'Kaydedilemedi.')).toContain('İnternetini kontrol et');
    expect(errorText(new Error('Maç başladı.'), 'Kaydedilemedi.')).toBe('Maç başladı.');
    expect(errorText('x', 'Kaydedilemedi.')).toBe('Kaydedilemedi.');
});
