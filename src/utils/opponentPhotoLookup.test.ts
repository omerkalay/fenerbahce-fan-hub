import { describe, expect, it } from 'vitest';
import { findOpponentPhoto } from './opponentPhotoLookup';

const players = [
    'Uğurcan Çakır', 'Okay Yokuşlu', 'Ozan Tufan', 'Ozan Kabak', 'Paul Onuachu',
    'Alexander Sørloth', 'Benjamin Bouchouari', 'Heung-min Son', 'Kerem Demirbay', 'Can Demirbay', 'Oulai'
].map((name, id) => ({ id, name, photo: name }));
const find = (name: string) => findOpponentPhoto(name, players);

describe('findOpponentPhoto', () => {
    it('matches spellings that differ between the providers', () => {
        expect(find('Ugurcan Cakir')).toBe('Uğurcan Çakır');
        expect(find('Alexander Sorloth')).toBe('Alexander Sørloth');
        expect(find('Son Heung-Min')).toBe('Heung-min Son');
        expect(find('Ebere Paul Onuachu')).toBe('Paul Onuachu');
        expect(find('Christ Oulai')).toBe('Oulai');
        expect(find('Ben Bouchouari')).toBe('Benjamin Bouchouari');
    });

    it('gives no photo rather than a wrong one', () => {
        expect(find('Ozan')).toBeNull();
        expect(find('Demirbay')).toBeNull();
        expect(find('Ozan Muhammed Kökçü')).toBeNull();
        expect(find('Mert Demirbay')).toBeNull();
        expect(find('')).toBeNull();
    });
});
