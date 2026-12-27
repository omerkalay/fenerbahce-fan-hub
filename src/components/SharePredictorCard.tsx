import PredictionBadgeIcon from './PredictionBadgeIcon';
import { localizeTeamName } from '../utils/localize';
import { formatPoints } from '../utils/xiPredictions';
import type { SharePredictor } from '../types';

const EXACT_SCORE_POINTS = 3;

const describeScore = (points: number) => (
    points === EXACT_SCORE_POINTS ? 'Tam skor' : points > 0 ? 'Doğru sonuç' : 'Tutmadı'
);

/** The best predictor of a match, posted automatically after full time. */
const SharePredictorCard = ({ predictor }: { predictor: SharePredictor }) => {
    const { winners, others, fenerbahceIsHome } = predictor;
    const shared = winners.length + others > 1;
    const [winner] = winners;
    const teams = ['Fenerbahçe', localizeTeamName(predictor.opponentName)];
    const goals = [predictor.fenerbahce, predictor.opponent];
    if (!fenerbahceIsHome) {
        teams.reverse();
        goals.reverse();
    }

    return (
        <article className="share-predictor">
            <PredictionBadgeIcon badgeId="leader" size={76} />
            <h2>{shared ? 'Haftanın tahmincileri' : 'Haftanın tahmincisi'}</h2>
            <div className={`share-predictor-names ${shared ? 'is-shared' : ''}`}>
                {winners.map((entry, index) => <span key={index}>{entry.name}</span>)}
                {others > 0 && <small>ve {others} kişi daha</small>}
            </div>
            <p className="share-predictor-points">
                {shared ? `Berabere, ${formatPoints(predictor.points)} puan` : `Bu maçta ${formatPoints(predictor.points)} puan`}
            </p>
            <p className="share-predictor-match">
                {teams[0]}
                <strong>{goals.every((value) => value != null) ? goals.join('-') : '-'}</strong>
                {teams[1]}
            </p>
            {predictor.regulationOnly && <p className="share-predictor-footer">90 dakika sonucu</p>}
            {!shared && (
                <dl className="share-predictor-rows">
                    {winner.scorePoints != null && (
                        <div>
                            <dt>Skor tahmini</dt>
                            <dd>{describeScore(winner.scorePoints)}</dd>
                            <dd>+{formatPoints(winner.scorePoints)}</dd>
                        </div>
                    )}
                    {winner.xiPoints != null && (
                        <div>
                            <dt>İlk 11 tahmini</dt>
                            <dd>{winner.xiCorrect ?? 0}/11 doğru</dd>
                            <dd>+{formatPoints(winner.xiPoints)}</dd>
                        </div>
                    )}
                </dl>
            )}
            <p className="share-predictor-footer">Bu maça {predictor.participants} kişi tahmin yaptı</p>
        </article>
    );
};

export default SharePredictorCard;
