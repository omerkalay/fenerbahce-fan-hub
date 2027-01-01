const { scorePrediction } = require('./scorePredictions');

/** Lineup points count half, as in the Genel table on the site (src/utils/xiPredictions.ts). */
const XI_OVERALL_WEIGHT = 0.5;

const rowsOf = (table) => Object.entries(table && typeof table === 'object' ? table : {});

/** Each fan's place in the season's Genel table; equal records share a place. */
const rankOverallTable = ({ score, xi, rank }) => {
    const totals = new Map();
    const add = (uid, points, exact = 0) => {
        const row = totals.get(uid) || { uid, points: 0, exact: 0 };
        totals.set(uid, { uid, points: row.points + points, exact: row.exact + exact });
    };
    for (const [uid, row] of rowsOf(score)) {
        if (Number(row?.played) > 0) add(uid, Number(row.points) || 0, Number(row.exact) || 0);
    }
    for (const [uid, row] of rowsOf(xi)) {
        if (Number(row?.played) > 0) add(uid, (Number(row.points) || 0) * XI_OVERALL_WEIGHT);
    }
    for (const [uid, row] of rowsOf(rank)) {
        if (Number(row?.points) > 0) add(uid, Number(row.points));
    }

    const places = new Map();
    let previous = null;
    [...totals.values()]
        .sort((left, right) => right.points - left.points || right.exact - left.exact)
        .forEach((row, index) => {
            const tied = previous && previous.points === row.points && previous.exact === row.exact;
            places.set(row.uid, tied ? places.get(previous.uid) : index + 1);
            previous = row;
        });
    return places;
};

/** Title and body of a fan's own result, with both scores in home-away order. */
const buildResultPush = ({ prediction, result, meta, place }) => {
    const isHome = meta?.fenerbahceIsHome !== false;
    const scoreText = ({ fenerbahce, opponent }) => (
        isHome ? `${fenerbahce}-${opponent}` : `${opponent}-${fenerbahce}`
    );
    const opponentName = String(meta?.opponentName || 'Rakip');
    const teams = isHome ? ['Fenerbahçe', opponentName] : [opponentName, 'Fenerbahçe'];
    const { points, exact } = scorePrediction(prediction, result);
    const title = exact ? `Tam bildin, +${points} puan`
        : points > 0 ? `Sonucu bildin, +${points} puan` : 'Bu sefer olmadı';
    const detail = !exact ? `Sen ${scoreText(prediction)} demiştin.`
        : place ? `Tahmin Ligi'nde ${place}. sıradasın.` : '';
    // This push replaces the full-time one, so it also says how extra time ended.
    const { penalties } = result;
    const shootout = !penalties ? ''
        : Number.isInteger(penalties.fenerbahce)
            ? `, penaltılar ${scoreText(penalties)}${penalties.won ? ', kazandık! 💛💙' : '.'}`
            : penalties.won ? ', penaltılarla kazandık! 💛💙' : ', maç penaltılarla bitti.';
    const length = result.extraTimeScore
        ? ` 90 dakika sonucu, uzatma sonunda ${scoreText(result.extraTimeScore)}${shootout || '.'}`
        : shootout && ` Maç sonu${shootout}`;
    const correction = result.correctedAt ? 'Skor düzeltildi. ' : '';
    return { title, body: `${correction}${teams[0]} ${scoreText(result)} ${teams[1]}.${length} ${detail}`.trim() };
};

module.exports = { buildResultPush, rankOverallTable };
