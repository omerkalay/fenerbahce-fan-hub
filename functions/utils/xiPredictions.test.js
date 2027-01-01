import { describe, expect, it } from 'vitest';
import { identifyStarters, scoreXiPrediction, xiPointsFor } from './xiPredictions.js';

const starter = (name, jersey) => ({ name, jersey: String(jersey) });
const score = (players, starters, squad = players) => scoreXiPrediction(players, identifyStarters(starters, squad));

describe('xi prediction scoring', () => {
    const isCorrect = (player, official) => score([{ id: 1, ...player }], [official]).correct === 1;

    it('matches by full name, surname or shirt number', () => {
        expect(isCorrect({ name: 'Edin Džeko', number: 9 }, starter('E. Dzeko', 9))).toBe(true);
        expect(isCorrect({ name: 'Edin Džeko', number: null }, starter('Edin Dzeko', 99))).toBe(true);
        expect(isCorrect({ name: 'İrfan Can Kahveci', number: 17 }, starter('Irfan Kahveci', 30))).toBe(true);
        expect(isCorrect({ name: 'Dorgeles Nene', number: null }, starter('Nene Dorgeles', 45))).toBe(true);
        expect(isCorrect({ name: 'Fred', number: 35 }, starter('Frederico Santos', 35))).toBe(true);
        expect(isCorrect({ name: 'Fred', number: 35 }, starter('Sofyan Amrabat', 34))).toBe(false);
    });

    it('gives a shared shirt number to the player with the right name', () => {
        const squad = [{ id: 1, name: 'Marco Asensio', number: 10 }, { id: 2, name: 'Adnan Efe Fettahoglu', number: 10 }];
        const starters = [starter('Marco Asensio', 10)];
        expect(score([squad[1]], starters, squad).correct).toBe(0);
        expect(score([squad[0]], starters, squad).correct).toBe(1);
    });

    it('tells two players with one surname apart by their numbers', () => {
        const squad = [{ id: 1, name: 'Efe Yılmaz', number: 4 }, { id: 2, name: 'Can Yılmaz', number: 14 }];
        expect(identifyStarters([starter('Yılmaz', 14), starter('Yılmaz', 4)], squad).map(({ id }) => id)).toEqual([2, 1]);
    });

    it('gives the same points in whatever order the players were picked', () => {
        const players = Array.from({ length: 9 }, (_, index) => ({ id: index, name: `Player ${index + 1}`, number: index + 11 }));
        const starters = [...players.map(({ name, number }) => starter(name, number)), starter('Romelu Lukaku', 9), starter('Çagri Balta', 99)];
        const [lukaku, balta] = [{ id: 20, name: 'Romelu Lukaku', number: 9 }, { id: 21, name: 'Çağrı Balta', number: 9 }];
        expect(score([...players, lukaku, balta], starters).points).toBe(16);
        expect(score([balta, lukaku, ...players], starters).points).toBe(16);
    });

    it('gives a point per starter with 9+ and 11 bonuses', () => {
        expect(xiPointsFor(8)).toBe(8);
        expect(xiPointsFor(9)).toBe(11);
        expect(xiPointsFor(10)).toBe(12);
        expect(xiPointsFor(11)).toBe(16);
    });

    it('counts each starter once', () => {
        const starters = Array.from({ length: 11 }, (_, index) => starter(`Player ${index + 1}`, index + 1));
        const players = Array.from({ length: 11 }, (_, index) => ({ id: index, name: `Player ${index + 1}`, number: index + 1 }));
        expect(score(players, starters)).toEqual({ correct: 11, points: 16, perfect: true });
        const duplicate = [...players.slice(0, 10), { id: 0, name: 'Player 1', number: 1 }];
        expect(score(duplicate, starters).correct).toBe(10);
    });
});
