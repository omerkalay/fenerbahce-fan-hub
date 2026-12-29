import { expect, it } from 'vitest';
import { localizePlayerName } from './playerDisplay';

it('shows the Turkish letters ESPN sends as codes', () => {
    expect(localizePlayerName('&#304;Smail Esat Buga')).toBe('İsmail Esat Buga');
    expect(localizePlayerName('Bahad&#305;R Han Gungordu')).toBe('Bahadır Han Güngördü');
});
