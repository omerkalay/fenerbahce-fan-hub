import { expect, it } from 'vitest';
import { listTodaysBirthdays } from './birthdays';

const players = [{ id: 1, name: 'Marco Asensio', date: '1996-01-21' }, { id: 2, name: 'Şubat', date: '2004-02-29' }];

it('goes by the date in Turkey', () => {
    expect(listTodaysBirthdays(players, Date.UTC(2027, 0, 20, 20, 59))).toEqual([]);
    expect(listTodaysBirthdays(players, Date.UTC(2027, 0, 20, 21))).toEqual([{ id: 1, name: 'Marco Asensio', age: 31 }]);
    expect(listTodaysBirthdays(players, Date.UTC(2027, 0, 21, 21))).toEqual([]);
});

it('shows a leap day birthday on 28 February in other years', () => {
    expect(listTodaysBirthdays(players, Date.UTC(2027, 1, 28, 9))[0].age).toBe(23);
    expect(listTodaysBirthdays(players, Date.UTC(2028, 1, 28, 9))).toEqual([]);
    expect(listTodaysBirthdays(players, Date.UTC(2028, 1, 29, 9))[0].age).toBe(24);
});
