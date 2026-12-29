export interface ListedRow<Row> {
    row: Row;
    /** Position in the whole list, from 0. */
    index: number;
}

/**
 * The rows of a list behind "Daha Fazla". Closed, it is always the same number of rows, whoever is
 * in them. Open, our first row follows at the end when it stands lower.
 */
export const shortenList = <Row>(
    rows: Row[],
    { expanded, closedCount, openCount, isOwn }: { expanded: boolean; closedCount: number; openCount: number; isOwn: (row: Row) => boolean }
): ListedRow<Row>[] => {
    const listed = rows.map((row, index) => ({ row, index }));
    if (!expanded) return listed.slice(0, closedCount);
    const own = listed.find(({ row }) => isOwn(row));
    return [...listed.slice(0, openCount), ...(own && own.index >= openCount ? [own] : [])];
};
