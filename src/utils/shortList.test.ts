import { expect, it } from 'vitest';
import { shortenList } from './shortList';

const rows = ['a', 'b', 'c', 'd', 'fb', 'e', 'fb2'];
const names = (expanded: boolean, openCount = 4) => shortenList(rows, { expanded, closedCount: 3, openCount, isOwn: (row) => row.startsWith('fb') })
    .map(({ row, index }) => `${index + 1}${row}`);

it('shows a fixed number of rows when closed and adds ours to the open list', () => {
    expect(names(false)).toEqual(['1a', '2b', '3c']);
    expect(names(true)).toEqual(['1a', '2b', '3c', '4d', '5fb']);
    expect(names(true, 5)).toEqual(['1a', '2b', '3c', '4d', '5fb']);
});
