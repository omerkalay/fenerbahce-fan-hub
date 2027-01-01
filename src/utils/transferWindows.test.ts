import { expect, it } from 'vitest';
import { listClosingDays } from './transferWindows';

const at = (date: string) => new Date(`${date}T12:00:00+03:00`).getTime();
const countries = {
    TUR: [{ opens: '2027-01-01', closes: '2027-02-05' }, { opens: '2027-06-21', closes: '2027-09-03' }],
    KSA: [{ opens: '2027-01-03', closes: '2027-01-31' }, { opens: '2027-07-22', closes: '2027-10-06' }],
    RUS: [{ opens: '2027-01-22', closes: '2027-02-18' }],
    USA: [{ opens: '2027-01-29', closes: '2027-03-25' }, { opens: '2027-07-10', closes: '2027-09-03' }],
    XYZ: [{ opens: '2027-01-01', closes: '2027-02-05' }]
};
const summary = (date: string) => listClosingDays(countries, at(date))?.groups.map(({ title, rows }) => [title, ...rows.map(({ name, day, note }) => `${name} ${day}, ${note}`)]);

it('sorts the other countries around the last day in Türkiye', () => {
    expect(summary('2027-01-08')).toEqual([
        ['Bizden sonra kapananlar', 'Rusya 18 Şubat, 22 Ocak’ta açılıyor', 'ABD 25 Mart, 29 Ocak’ta açılıyor'],
        ['Bizden önce kapananlar', 'Suudi Arabistan 31 Ocak, 23 gün kaldı']
    ]);
    expect(listClosingDays(countries, at('2027-02-05'))?.turkey.note).toBe('Bugün kapanıyor');
});

it('stays until the last one has closed and comes back before summer', () => {
    expect(listClosingDays(countries, at('2027-03-25'))?.turkey).toMatchObject({ note: 'Kapandı', isClosed: true });
    expect(summary('2027-03-26')).toBeUndefined();
    expect(summary('2027-06-01')).toEqual([
        ['Bizden sonra kapananlar', 'Suudi Arabistan 6 Ekim, 22 Temmuz’da açılıyor'],
        ['Bizimle aynı gün kapananlar', 'ABD 3 Eylül, 10 Temmuz’da açılıyor']
    ]);
});

it('needs the dates of Türkiye', () => {
    expect(listClosingDays(null, at('2027-01-08'))).toBeNull();
    expect(listClosingDays({ RUS: countries.RUS }, at('2027-01-08'))).toBeNull();
});
