import { useEffect, useState } from 'react';
import { fetchSquadWithFormer } from '../services/api';
import { localizeTeamName } from '../utils/localize';
import { useOpponentPhotos } from '../hooks/useOpponentPhotos';
import { buildSquadPhotoMaps, findPlayerPhoto, normalizeLookupKey } from '../utils/squadPhotoLookup';
import type { SquadPhotoMaps } from '../utils/squadPhotoLookup';
import type { MatchEvent, MatchLineups as MatchLineupsType } from '../types';
import { buildContributionMap } from '../utils/lineupContributions';
import { formatSoccerMinute } from './match-lineups/formation-engine';
import LineupChangeList from './LineupChangeList';
import MiniPitch from './match-lineups/MiniPitch';
import BenchList from './match-lineups/BenchList';
import SubstitutionList from './match-lineups/SubstitutionList';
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

    const orderedTabs: { key: 'home' | 'away'; label: string }[] = homeIsFb
        ? [
            { key: 'home', label: localizedHomeName },
            { key: 'away', label: localizedAwayName }
        ]
        : awayIsFb
            ? [
                { key: 'away', label: localizedAwayName },
                { key: 'home', label: localizedHomeName }
            ]
            : [
                { key: 'home', label: localizedHomeName },
                { key: 'away', label: localizedAwayName }
            ];
    const tabs = orderedTabs.filter((tab) => tab.key === 'home' ? Boolean(normalizedLineups.home) : Boolean(normalizedLineups.away));

    const activeLineup = activeTab === 'home' ? normalizedLineups.home : normalizedLineups.away;
    const resolvedTab = activeLineup ? activeTab : tabs[0]?.key;
    const resolvedLineup = resolvedTab === 'home' ? normalizedLineups.home : normalizedLineups.away;
    if (!resolvedTab || !resolvedLineup) return null;

    const activeTeamName = resolvedTab === 'home' ? homeName : awayName;
    const activeTeamIsFb = isFenerbahce(activeTeamName);
    // Player pages cover the current season, like the squad photos.
    const opensPlayerPages = activeTeamIsFb && useSquadPhotos;
    const contributions = events ? buildContributionMap(events, resolvedLineup.teamId) : undefined;
    const subOutByPlayer = new Map<string, string>();
    const cameOn = new Set<string>();

    resolvedLineup.substitutions.forEach((sub) => {
        if (sub.playerOut) subOutByPlayer.set(normalizeLookupKey(sub.playerOut), formatSoccerMinute(sub.minute));
        if (sub.playerIn) cameOn.add(normalizeLookupKey(sub.playerIn));
    });
    const unusedBench = resolvedLineup.bench.filter((player) => !cameOn.has(normalizeLookupKey(player.name)));

    return (
        <div className={embedded ? 'w-full' : 'glass-panel rounded-xl p-4'}>
            {!embedded && <h4 className="mb-3 text-sm font-bold text-white">Kadro</h4>}

            <div className="mb-4 flex rounded-xl bg-white/5 p-1">
                {tabs.map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        aria-pressed={resolvedTab === tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        className={`flex-1 min-h-10 rounded-lg px-2 text-sm font-semibold transition-all ${
                            resolvedTab === tab.key
                                ? 'bg-[var(--app-wash-strong)] text-[var(--app-text)]'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            <MiniPitch
                lineup={resolvedLineup}
                isFenerbahceTeam={opensPlayerPages}
                findPhoto={activeTeamIsFb ? (name) => findPlayerPhoto(name, photoMaps) : findOpponentPhoto}
                subOutByPlayer={subOutByPlayer}
                contributions={contributions}
                newcomers={activeTeamIsFb ? changes?.cameIn : undefined}
            />

            {activeTeamIsFb && changes && <LineupChangeList changes={changes} className="mt-5" />}
            <SubstitutionList
                substitutions={resolvedLineup.substitutions}
                players={[...resolvedLineup.starters, ...resolvedLineup.bench]}
                contributions={contributions}
                isFenerbahceTeam={opensPlayerPages}
            />
            <BenchList bench={unusedBench} isFenerbahceTeam={opensPlayerPages} />
        </div>
    );
}

export default MatchLineups;
