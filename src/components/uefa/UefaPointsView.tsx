import { useRef, useState } from 'react';
import type { CountryPoints } from '../../types';
import SectionTabs from '../SectionTabs';
import ClubPointsView from './ClubPointsView';
import CountryPointsView from './CountryPointsView';

type Side = 'clubs' | 'countries';

const SIDES: Array<{ id: Side; label: string }> = [
    { id: 'clubs', label: 'Kulüpler' },
    { id: 'countries', label: 'Ülkeler' }
];

/** UEFA's two five-season rankings: Fenerbahçe among the clubs, Türkiye among the countries. */
const UefaPointsView = ({ points }: { points: CountryPoints }) => {
    const [side, setSide] = useState<Side>('clubs');
    const areaRef = useRef<HTMLDivElement>(null);
    const ranking = points.clubRanking;
    if (!ranking?.around?.length) return <CountryPointsView points={points} />;

    return (
        <div ref={areaRef}>
            <SectionTabs
                label="UEFA puanı"
                look="pills"
                tabs={SIDES}
                value={side}
                onChange={setSide}
                renderTab={(id) => (id === 'clubs' ? <ClubPointsView ranking={ranking} /> : <CountryPointsView points={points} />)}
                areaRef={areaRef}
                passOn
                className="mx-4 mt-4"
            />
        </div>
    );
};

export default UefaPointsView;
