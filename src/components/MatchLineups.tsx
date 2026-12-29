import { useEffect, useRef, useState } from 'react';
import { fetchSquadWithFormer } from '../services/api';
import { localizeTeamName } from '../utils/localize';
import { useOpponentPhotos } from '../hooks/useOpponentPhotos';
import { buildSquadPhotoMaps, findPlayerPhoto, normalizeLookupKey } from '../utils/squadPhotoLookup';
import type { SquadPhotoMaps } from '../utils/squadPhotoLookup';
import type { MatchEvent, MatchLineups as MatchLineupsType } from '../types';
import { buildContributionMap } from '../utils/lineupContributions';
import { formatSoccerMinute } from './match-lineups/formation-engine';
import LineupChangeList from './LineupChangeList';
import SectionTabs from './SectionTabs';
import MiniPitch from './match-lineups/MiniPitch';
import BenchList from './match-lineups/BenchList';
import SubstitutionList from './match-lineups/SubstitutionList';
import { FENERBAHCE_ESPN_ID } from '../utils/uefaTies';
import { normalizeMatchLineups } from '../utils/lineupData';
import type { LineupChanges } from '../utils/lineupChanges';

const FENERBAHCE_NAMES = ['fenerbahce', 'fenerbahce sk'];

const normalizeTeamKey = (value: string): string =>
    localizeTeamName(String(value || '')).trim().toLocaleLowerCase('tr-TR')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const isFenerbahce = (name: string): boolean => {
    const normalized = normalizeTeamKey(name);
    return FENERBAHCE_NAMES.some((fb) => normalized.includes(fb));
};

const EMPTY_PHOTO_MAPS: SquadPhotoMaps = { byName: {}, byAlias: {} };

interface MatchLineupsProps {
    lineups: MatchLineupsType;
    homeTeamName?: string;
    awayTeamName?: string;
    matchId?: string;
    useSquadPhotos?: boolean;
    embedded?: boolean;
    /** Goal and assist icons come from these events. */
    events?: MatchEvent[];
    /** Fenerbahçe's changes since the last match, shown before kickoff. */
    changes?: LineupChanges | null;
}

function MatchLineups({ lineups, homeTeamName, awayTeamName, matchId, useSquadPhotos = true, embedded = false, events, changes }: MatchLineupsProps) {
    const normalizedLineups = normalizeMatchLineups(lineups);
    const homeName = homeTeamName || normalizedLineups.home?.teamName || 'Ev Sahibi';
    const awayName = awayTeamName || normalizedLineups.away?.teamName || 'Deplasman';
    const localizedHomeName = localizeTeamName(homeName);
    const localizedAwayName = localizeTeamName(awayName);
    const homeIsFb = isFenerbahce(homeName);
    const awayIsFb = isFenerbahce(awayName);
    const defaultTab: 'home' | 'away' = homeIsFb ? 'home' : awayIsFb ? 'away' : 'home';
    const [activeTab, setActiveTab] = useState<'home' | 'away'>(defaultTab);
    const areaRef = useRef<HTMLDivElement>(null);
    const [photoMaps, setPhotoMaps] = useState<SquadPhotoMaps>(EMPTY_PHOTO_MAPS);
    const hasPhotoMaps = Object.keys(photoMaps.byName).length > 0 || Object.keys(photoMaps.byAlias).length > 0;

    useEffect(() => {
        setActiveTab(defaultTab);
    }, [matchId, defaultTab]);

    useEffect(() => {
        if (!useSquadPhotos || (!homeIsFb && !awayIsFb) || hasPhotoMaps) return;

        let mounted = true;
        fetchSquadWithFormer()
            .then((squad) => {
                if (!mounted) return;
                setPhotoMaps(buildSquadPhotoMaps(squad));
            })
            .catch((error) => {
                console.error('Lineup squad photo load error:', error);
            });

        return () => {
            mounted = false;
        };
    }, [awayIsFb, hasPhotoMaps, homeIsFb, useSquadPhotos]);

    const opponentLineup = homeIsFb ? normalizedLineups.away : awayIsFb ? normalizedLineups.home : null;
    const findOpponentPhoto = useOpponentPhotos(useSquadPhotos ? opponentLineup?.teamId : null);

    const orderedTabs: { id: 'home' | 'away'; label: string }[] = homeIsFb
        ? [
            { id: 'home', label: localizedHomeName },
            { id: 'away', label: localizedAwayName }
        ]
        : awayIsFb
            ? [
                { id: 'away', label: localizedAwayName },
                { id: 'home', label: localizedHomeName }
            ]
            : [
                { id: 'home', label: localizedHomeName },
                { id: 'away', label: localizedAwayName }
            ];
    const tabs = orderedTabs.filter((tab) => tab.id === 'home' ? Boolean(normalizedLineups.home) : Boolean(normalizedLineups.away));

    const activeLineup = activeTab === 'home' ? normalizedLineups.home : normalizedLineups.away;
    const resolvedTab = activeLineup ? activeTab : tabs[0]?.id;
    if (!resolvedTab) return null;

    const renderTeam = (side: 'home' | 'away') => {
        const lineup = side === 'home' ? normalizedLineups.home : normalizedLineups.away;
        if (!lineup) return null;
        const activeTeamName = side === 'home' ? homeName : awayName;
        const activeTeamIsFb = isFenerbahce(activeTeamName);
        // Player pages and cards cover the current season, like the squad photos.
        const clubId = !useSquadPhotos ? null : activeTeamIsFb ? FENERBAHCE_ESPN_ID : lineup.teamId;
        const contributions = events ? buildContributionMap(events, lineup.teamId) : undefined;
        const subOutByPlayer = new Map<string, string>();
        const cameOn = new Set<string>();

        lineup.substitutions.forEach((sub) => {
            if (sub.playerOut) subOutByPlayer.set(normalizeLookupKey(sub.playerOut), formatSoccerMinute(sub.minute));
            if (sub.playerIn) cameOn.add(normalizeLookupKey(sub.playerIn));
        });
        const unusedBench = lineup.bench.filter((player) => !cameOn.has(normalizeLookupKey(player.name)));

        return (
            <>
                <MiniPitch
                    lineup={lineup}
                    clubId={clubId}
                    findPhoto={activeTeamIsFb ? (name) => findPlayerPhoto(name, photoMaps) : findOpponentPhoto}
                    subOutByPlayer={subOutByPlayer}
                    contributions={contributions}
                    newcomers={activeTeamIsFb ? changes?.cameIn : undefined}
                />

                {activeTeamIsFb && changes && <LineupChangeList changes={changes} className="mt-5" />}
                <SubstitutionList
                    substitutions={lineup.substitutions}
                    players={[...lineup.starters, ...lineup.bench]}
                    contributions={contributions}
                    clubId={clubId}
                />
                <BenchList bench={unusedBench} clubId={clubId} />
            </>
        );
    };

    return (
        <div ref={areaRef} className={embedded ? 'w-full' : 'glass-panel rounded-xl p-4'}>
            {!embedded && <h4 className="mb-3 text-base font-bold text-white">Kadro</h4>}

            <SectionTabs
                look="pills"
                label="Kadrosu gösterilen takım"
                tabs={tabs}
                value={resolvedTab}
                onChange={setActiveTab}
                renderTab={renderTeam}
                areaRef={areaRef}
                passOn
                className="mb-4"
            />
        </div>
    );
}

export default MatchLineups;
