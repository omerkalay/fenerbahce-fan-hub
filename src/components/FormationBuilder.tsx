import { useState, useEffect, useMemo, useRef } from 'react';
import { fetchSquad, subscribePlayerStatus } from '../services/api';
import { Share2 } from 'lucide-react';
import PillSelect from './PillSelect';
import { FORMATION_PLACE_SLOTS, PITCH_SVG, formations } from '../data/formations';
import LineupCardSheet from './LineupCardSheet';
import PlayerSelectionModal from './PlayerSelectionModal';
import PlayerActionSheet from './PlayerActionSheet';
import PlayerImage from './PlayerImage';
import PlayerPool from './PlayerPool';
import { PlayerAvailabilityIcon } from './PlayerAvailabilityMark';
import XiPredictionPanel from './XiPredictionPanel';
import type { Player, FormationDraft, FormationName, PitchPlayers, PlayerStatusEntry, PositionCoord } from '../types';
import { readFormationDraft, saveFormationDraft } from '../utils/formationStorage';
import useRetryCount from '../hooks/useRetryCount';
import { readSaved } from '../utils/savedData';
import { buildAvailabilityMap, getAvailability } from '../utils/playerAvailability';
import { localizeTeamName } from '../utils/localize';
import { fitFormation } from '../utils/fitFormation';
import { placeLineup } from '../utils/placeLineup';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import useRecentStarts from '../hooks/useRecentStarts';
import { loadPreviousLineup } from '../hooks/useLineupChanges';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { showSiteNotice } from '../utils/siteNotice';

interface FormationBuilderProps {
    adminMode?: boolean;
    initialDraft?: FormationDraft | null;
    onDraftChange?: (draft: FormationDraft) => void;
}

const CONTROL_BUTTON = 'flex h-10 items-center justify-center whitespace-nowrap rounded-full bg-white/10 text-sm font-semibold text-white transition-colors hover:bg-white/15 disabled:text-slate-500 disabled:hover:bg-white/10';

const FormationBuilder = ({ adminMode = false, initialDraft = null, onDraftChange }: FormationBuilderProps) => {
    const retryCount = useRetryCount();
    const [savedDraft] = useState(() => adminMode ? null : readFormationDraft());
    const [squad, setSquad] = useState<Player[]>(() => readSaved<Player[]>('squad') ?? []);
    const [pitchPlayers, setPitchPlayers] = useState<PitchPlayers>(() => Object.fromEntries(
        (savedDraft?.players ?? []).map(({ slot, ...player }) => [slot, player])
    ));
    const [formation, setFormation] = useState<FormationName>(savedDraft?.formation ?? '4-2-3-1');
    const [loading, setLoading] = useState<boolean>(squad.length === 0);
    const [showPlayerModal, setShowPlayerModal] = useState<boolean>(false);
    const recentStarts = useRecentStarts(showPlayerModal);
    const [selectedPosition, setSelectedPosition] = useState<string | null>(null);
    const [actionPosition, setActionPosition] = useState<string | null>(null);
    const [movingPosition, setMovingPosition] = useState<string | null>(null);
    const [isSharing, setIsSharing] = useState<boolean>(false);
    const [isTouchDevice, setIsTouchDevice] = useState<boolean>(false);
    const [playerStatuses, setPlayerStatuses] = useState<PlayerStatusEntry[]>([]);
    const availability = useMemo(() => buildAvailabilityMap(playerStatuses), [playerStatuses]);
    const [lastLineupLoading, setLastLineupLoading] = useState<boolean>(false);
    const { modes } = useDataSource();
    const appliedDraftRef = useRef<string>('');

    useEffect(() => {
        let cancelled = false;
        const loadSquad = async () => {
            const data = await fetchSquad();
            if (cancelled) return;
            setSquad(data);
            // Do not erase a saved lineup when the squad endpoint is unavailable.
            if (!adminMode && data.length > 0) {
                setPitchPlayers((previous) => Object.fromEntries(
                    Object.entries(previous).flatMap(([slot, player]) => {
                        const current = data.find((candidate) => candidate.id === player.id);
                        return current ? [[slot, current]] : [];
                    })
                ));
            }
            setLoading(false);
        };
        loadSquad();
        return () => { cancelled = true; };
    }, [adminMode, retryCount]);

    useEffect(() => subscribePlayerStatus(
        setPlayerStatuses,
        (error) => console.error('Player status lookup failed:', error)
    ), []);

    useEffect(() => {
        if (!adminMode) saveFormationDraft(formation, pitchPlayers);
    }, [adminMode, formation, pitchPlayers]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || (navigator as Navigator & { msMaxTouchPoints?: number }).msMaxTouchPoints! > 0;
            setIsTouchDevice(hasTouch);
        }
    }, []);

    const handleDragStart = (e: React.DragEvent<HTMLDivElement>, player: Player) => {
        e.dataTransfer.setData('player', JSON.stringify(player));
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>, positionKey: string) => {
        e.preventDefault();
        const player: Player = JSON.parse(e.dataTransfer.getData('player'));
        const sourcePosition = e.dataTransfer.getData('sourcePosition');

        if (sourcePosition) {
            const targetPlayer = pitchPlayers[positionKey];

            setPitchPlayers(prev => {
                const newState = { ...prev };

                if (targetPlayer) {
                    newState[sourcePosition] = targetPlayer;
                    newState[positionKey] = player;
                } else {
                    delete newState[sourcePosition];
                    newState[positionKey] = player;
                }

                return newState;
            });
        } else {
            const isAlreadyOnPitch = Object.values(activePitchPlayers).some(p => p.id === player.id);
            if (isAlreadyOnPitch) {
                return;
            }

            setPitchPlayers(prev => ({
                ...prev,
                [positionKey]: player
            }));
        }
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
    };

    const isPitchEmptyRef = useRef(true);

    const showLastLineup = async () => {
        setLastLineupLoading(true);
        try {
            const season = getCurrentSeasonStartYear();
            const useSnapshot = modes.fixtures === 'cache';
            // Before a season's first match the last one is in the season before.
            const last = await loadPreviousLineup(Date.now(), season, useSnapshot)
                ?? await loadPreviousLineup(Date.now(), season - 1, useSnapshot);
            // A player placed meanwhile must not be lost.
            if (!isPitchEmptyRef.current) return;
            const placed = last && placeLineup(last.lineup, squad);
            if (!placed) {
                showSiteNotice('Son maçın ilk 11\'i bulunamadı. Biraz sonra tekrar dene.');
                return;
            }
            setFormation(placed.formation);
            setPitchPlayers(placed.players);
            showSiteNotice([
                `${localizeTeamName(last.opponentName)} maçının ilk 11'i.`,
                placed.missing.length > 0 && `Artık kadroda olmayanların yeri boş: ${placed.missing.join(', ')}.`
            ].filter(Boolean).join(' '));
        } catch (error) {
            console.error('Last lineup could not be loaded:', error);
            showSiteNotice('Son maçın ilk 11\'i yüklenemedi. Tekrar dene.');
        } finally {
            setLastLineupLoading(false);
        }
    };

    const removePlayer = (positionKey: string) => {
        setPitchPlayers(prev => {
            const newState = { ...prev };
            delete newState[positionKey];
            return newState;
        });
    };

    const openPlayerPicker = (posKey: string) => {
        setSelectedPosition(posKey);
        setShowPlayerModal(true);
    };

    const movePlayer = (from: string, to: string) => {
        setPitchPlayers(({ [from]: player, [to]: other, ...rest }) => ({
            ...rest,
            [to]: player,
            ...(other && { [from]: other })
        }));
    };

    // Trying several formations in a row always starts from the lineup the fan made, so nobody drifts away.
    const arrangedRef = useRef({ formation, players: pitchPlayers });
    const fittedRef = useRef<PitchPlayers | null>(null);
    const changeFormation = (next: FormationName) => {
        if (fittedRef.current !== pitchPlayers) arrangedRef.current = { formation, players: pitchPlayers };
        const fitted = fitFormation(arrangedRef.current.players, arrangedRef.current.formation, next);
        fittedRef.current = fitted;
        setPitchPlayers(fitted);
        setFormation(next);
    };

    const clearPitch = () => {
        const before = { formation, pitchPlayers };
        setPitchPlayers({});
        setMovingPosition(null);
        showSiteNotice('Kadro temizlendi.', {
            label: 'Geri al',
            run: () => {
                setFormation(before.formation);
                setPitchPlayers(before.pitchPlayers);
            }
        });
    };

    const handlePositionClick = (posKey: string) => {
        if (movingPosition) {
            if (movingPosition !== posKey) movePlayer(movingPosition, posKey);
            setMovingPosition(null);
            return;
        }
        if (pitchPlayers[posKey]) {
            setActionPosition(posKey);
        } else {
            openPlayerPicker(posKey);
        }
    };

    const handlePlayerSelect = (player: Player) => {
        if (selectedPosition) {
            const isAlreadyOnPitch = Object.values(activePitchPlayers).some(p => p.id === player.id);
            if (!isAlreadyOnPitch) {
                setPitchPlayers(prev => ({
                    ...prev,
                    [selectedPosition]: player
                }));
            }
        }
        setShowPlayerModal(false);
        setSelectedPosition(null);
    };

    const currentPositions = formations[formation];
    const activePositionKeys = Object.keys(currentPositions);
    const activePitchPlayers: PitchPlayers = activePositionKeys.reduce<PitchPlayers>((acc, key) => {
        if (pitchPlayers[key]) {
            acc[key] = pitchPlayers[key];
        }
        return acc;
    }, {});
    const filledSpots = Object.keys(activePitchPlayers).length;
    useEffect(() => { isPitchEmptyRef.current = filledSpots === 0; }, [filledSpots]);
    const totalSpots = Object.keys(currentPositions).length;

    useEffect(() => {
        if (!initialDraft || squad.length === 0) return;
        const draftKey = JSON.stringify(initialDraft);
        if (appliedDraftRef.current === draftKey) return;

        const restored: PitchPlayers = {};
        initialDraft.players.forEach((draftPlayer) => {
            const player = squad.find((candidate) => candidate.id === draftPlayer.id)
                || squad.find((candidate) => candidate.name === draftPlayer.name);
            if (player && formations[initialDraft.formation]?.[draftPlayer.slot]) {
                restored[draftPlayer.slot] = player;
            }
        });
        setFormation(initialDraft.formation);
        setPitchPlayers(restored);
        appliedDraftRef.current = draftKey;
    }, [initialDraft, squad]);

    useEffect(() => {
        if (!onDraftChange) return;
        const slotRank = new Map(
            (FORMATION_PLACE_SLOTS[formation] || Object.keys(currentPositions))
                .map((slot, index) => [slot, index])
        );
        onDraftChange({
            formation,
            players: Object.entries(pitchPlayers)
                .filter(([slot]) => Object.prototype.hasOwnProperty.call(currentPositions, slot))
                .sort(([leftSlot], [rightSlot]) => (
                    (slotRank.get(leftSlot) ?? Number.MAX_SAFE_INTEGER)
                    - (slotRank.get(rightSlot) ?? Number.MAX_SAFE_INTEGER)
                ))
                .map(([slot, player]) => ({
                    slot,
                    id: player.id,
                    name: player.name,
                    position: player.position,
                    number: Number(player.number || 0)
                }))
        });
    }, [currentPositions, formation, onDraftChange, pitchPlayers]);

    const sortedPositions: [string, PositionCoord][] = Object.entries(currentPositions).sort(([, a], [, b]) => {
        return parseFloat(a.top) - parseFloat(b.top);
    });

    return (
        <div className="h-full flex flex-col pb-6">
            {/* Controls */}
            {movingPosition ? (
                <div className="mb-3 flex h-10 items-center justify-between gap-2 px-1">
                    <p className="min-w-0 truncate text-sm text-white">
                        <strong className="text-yellow-400">{pitchPlayers[movingPosition]?.name.split(' ').pop()}</strong> nereye geçsin?
                    </p>
                    <button type="button" onClick={() => setMovingPosition(null)} className={`${CONTROL_BUTTON} px-4`}>Vazgeç</button>
                </div>
            ) : (
            <div className="mb-3 flex items-center gap-2 px-1">
                <PillSelect label="Diziliş" className="w-[6.5rem] large:w-32" value={formation} onChange={(next) => {
                    changeFormation(next as FormationName);
                }}>
                    {Object.keys(formations).map(f => (
                        <option key={f} value={f}>{f}</option>
                    ))}
                </PillSelect>
                <span className="text-sm text-slate-400 max-[359px]:sr-only" aria-label={`${filledSpots}/${totalSpots} oyuncu`}>{filledSpots}/{totalSpots}</span>
                <div className="ml-auto flex items-center gap-2">
                    {/* An empty pitch has nothing to clear, so the same place offers the last lineup. */}
                    {!adminMode && !filledSpots ? (
                        <button
                            type="button"
                            aria-label="Son maçın ilk 11'ini göster"
                            onClick={showLastLineup}
                            disabled={lastLineupLoading || squad.length === 0}
                            className={`${CONTROL_BUTTON} px-4`}
                        >
                            Son 11
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={clearPitch}
                            disabled={!filledSpots}
                            className={`${CONTROL_BUTTON} px-4`}
                        >
                            Temizle
                        </button>
                    )}
                    {!adminMode && (
                        <button
                            type="button"
                            aria-label="Kadroyu paylaş veya indir"
                            onClick={() => setIsSharing(true)}
                            disabled={!filledSpots}
                            className={`${CONTROL_BUTTON} w-10`}
                        >
                            <Share2 className="h-[18px] w-[18px]" />
                        </button>
                    )}
                </div>
            </div>

            )}

            {/* Pitch Container */}
            <div
                className="relative w-full aspect-[2/3] overflow-hidden mx-auto max-w-sm rounded-xl mb-6"
                style={{
                    backgroundImage: `url("${PITCH_SVG}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center'
                }}>

                {/* Positions */}
                {sortedPositions.map(([posKey, style]) => {
                    const player = pitchPlayers[posKey];
                    const entry = player ? getAvailability(availability, player) : null;
                    return (
                        <div
                            key={posKey}
                            className="absolute transform -translate-x-1/2 -translate-y-1/2 w-16 h-16 flex items-center justify-center transition-all duration-200"
                            // Lifted a little so the keeper's name stays inside the pitch.
                            style={posKey === 'GK' ? { ...style, top: '91%' } : style}
                            onDrop={(e) => handleDrop(e, posKey)}
                            onDragOver={handleDragOver}
                            onClick={() => handlePositionClick(posKey)}
                        >
                            {player ? (
                                <div
                                    role="button"
                                    tabIndex={0}
                                    aria-haspopup="dialog"
                                    aria-label={`${player.name}, değiştir veya kaldır`}
                                    className="relative w-full h-full flex flex-col items-center rounded-xl group focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
                                    onKeyDown={(e) => {
                                        if (e.key !== 'Enter' && e.key !== ' ') return;
                                        e.preventDefault();
                                        handlePositionClick(posKey);
                                    }}
                                    draggable={!adminMode && !isTouchDevice}
                                    onDragStart={(e) => {
                                        e.dataTransfer.setData('player', JSON.stringify(player));
                                        e.dataTransfer.setData('sourcePosition', posKey);
                                    }}
                                >
                                    <div className={`w-12 h-12 shrink-0 rounded-full border-2 overflow-hidden bg-slate-800 shadow-lg relative z-10 ${movingPosition && movingPosition !== posKey ? 'border-white' : 'border-yellow-400'} ${movingPosition === posKey ? 'scale-125' : ''} group-hover:scale-110 transition-transform cursor-pointer`}>
                                        <PlayerImage
                                            src={player.photo}
                                            alt={player.name}
                                            className="w-full h-full object-cover"
                                            fallback={
                                            <div className="w-full h-full flex items-center justify-center text-xs font-bold">{player.number}</div>
                                            }
                                        />
                                    </div>
                                    {entry && (
                                        <PlayerAvailabilityIcon entry={entry} className="left-0.5 top-0" />
                                    )}
                                    <div className="mt-1 shrink-0 bg-slate-900/90 px-2 py-0.5 rounded text-[0.625rem] text-white font-semibold truncate w-20 large:w-[4.5rem] large:px-1 text-center border border-white/10 backdrop-blur-sm shadow-sm z-20">
                                        {player.name.split(' ').pop()}
                                    </div>
                                </div>
                            ) : (
                                <div className="w-10 h-10 rounded-full border-2 border-dashed border-white/40 bg-white/5 flex items-center justify-center hover:bg-white/10 hover:border-yellow-400/50 transition-all cursor-pointer">
                                    <span className="text-2xl text-white/50 hover:text-yellow-400">+</span>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {!adminMode && <XiPredictionPanel players={Object.values(pitchPlayers)} slots={Object.keys(pitchPlayers)} formation={formation} availability={availability} />}

            {/* Dragging needs a mouse; on touch the + on the pitch opens the picker. */}
            {!adminMode && !isTouchDevice && (
                <PlayerPool
                    squad={squad}
                    loading={loading}
                    isTouchDevice={isTouchDevice}
                    availability={availability}
                    onDragStart={handleDragStart}
                />
            )}

            {actionPosition && pitchPlayers[actionPosition] && (
                <PlayerActionSheet
                    player={pitchPlayers[actionPosition]}
                    onMove={() => {
                        setActionPosition(null);
                        setMovingPosition(actionPosition);
                    }}
                    onReplace={() => {
                        setActionPosition(null);
                        openPlayerPicker(actionPosition);
                    }}
                    onRemove={() => {
                        setActionPosition(null);
                        removePlayer(actionPosition);
                    }}
                    onClose={() => setActionPosition(null)}
                />
            )}

            {isSharing && <LineupCardSheet formation={formation} players={activePitchPlayers} onClose={() => setIsSharing(false)} />}

            {/* Player Selection Modal */}
            <PlayerSelectionModal
                visible={showPlayerModal}
                squad={squad}
                slot={selectedPosition}
                activePitchPlayers={activePitchPlayers}
                availability={availability}
                recentStarts={recentStarts}
                onSelect={handlePlayerSelect}
                onClose={() => {
                    setShowPlayerModal(false);
                    setSelectedPosition(null);
                }}
            />
        </div>
    );
};

export default FormationBuilder;
