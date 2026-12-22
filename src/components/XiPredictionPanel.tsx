import { useEffect, useState } from 'react';
import { get, onValue, ref } from 'firebase/database';
import { CheckCircle, ClipboardList } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { submitXiPrediction } from '../services/api';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { isPredictableMatch } from '../utils/predictions';
import { localizeTeamName } from '../utils/localize';
import { getAvailability, isLeagueMatch, type AvailabilityMap } from '../utils/playerAvailability';
import { XI_LOCK_BEFORE_KICKOFF_MS, XI_SIZE } from '../utils/xiPredictions';
import type { MatchData, Player, XiPredictionEntry } from '../types';

interface XiPredictionPanelProps {
    players: Player[];
    formation: string;
    availability?: AvailabilityMap;
}

const FENERBAHCE_ID = 3052;

const formatLockTime = (timestamp: number) => new Date(timestamp).toLocaleString('tr-TR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul'
});

const sameLineup = (entry: XiPredictionEntry | null, players: Player[]) => {
    if (!entry) return false;
    const saved = new Set((entry.players || []).map((player) => String(player.id)));
    return saved.size === players.length && players.every((player) => saved.has(String(player.id)));
};

/**
 * Lets a fan send the eleven on the builder's pitch as their İlk 11 tahmini
 * for the next league or European match.
 */
const XiPredictionPanel = ({ players, formation, availability }: XiPredictionPanelProps) => {
    const { user, signInWithGoogle } = useAuth();
    const [match, setMatch] = useState<MatchData | null>(null);
    const [entry, setEntry] = useState<XiPredictionEntry | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => onValue(ref(database, 'cache/nextMatch'), (snapshot) => {
        setMatch(snapshot.val() as MatchData | null);
    }, () => setMatch(null)), []);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, []);

    const matchId = match?.id != null ? String(match.id) : null;

    useEffect(() => {
        if (!matchId || !user) {
            setEntry(null);
            return;
        }
        let active = true;
        get(ref(database, `predictions/xi/matches/${matchId}/entries/${user.uid}`))
            .then((snapshot) => {
                if (active) setEntry(snapshot.val() as XiPredictionEntry | null);
            })
            .catch((loadError) => console.error('Own XI prediction lookup failed:', loadError));
        return () => {
            active = false;
        };
    }, [matchId, user]);

    if (!match || !matchId || !isPredictableMatch(match)) return null;

    const lockAt = match.startTimestamp * 1000 - XI_LOCK_BEFORE_KICKOFF_MS;
    const locked = now >= lockAt;
    const fenerbahceIsHome = match.homeTeam.id === FENERBAHCE_ID;
    const opponent = localizeTeamName((fenerbahceIsHome ? match.awayTeam : match.homeTeam).name);
    const complete = players.length === XI_SIZE;
    const unchanged = sameLineup(entry, players);

    const missing = players.flatMap((player) => {
        const status = getAvailability(availability, player)?.status;
        if (status === 'injured') return [`${player.name} sakat`];
        return status === 'suspended' && isLeagueMatch(match) ? [`${player.name} cezalı`] : [];
    });

    const handleSave = async () => {
        if (saving || locked) return;
        setError(null);
        if (!user) {
            try {
                await signInWithGoogle();
            } catch (signInError) {
                setError(getSignInErrorMessage(signInError));
            }
            return;
        }
        setSaving(true);
        try {
            const saved = await submitXiPrediction(matchId, players.map((player) => player.id), formation, await user.getIdToken());
            setEntry({
                players: players.map((player) => ({ id: player.id, name: player.name, number: player.number ?? null })),
                formation: saved.formation,
                updatedAt: saved.updatedAt
            });
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'İlk 11 tahmini kaydedilemedi.');
        } finally {
            setSaving(false);
        }
    };

    const status = locked
        ? entry ? 'Tahminin kilitlendi · Maç sonunda puanlanacak' : 'Tahminler kilitlendi'
        : entry
            ? unchanged ? 'Sahadaki 11 tahmin olarak kayıtlı' : 'Kayıtlı tahminin farklı, güncelleyebilirsin'
            : `Kilit: ${formatLockTime(lockAt)}`;
    const buttonLabel = saving
        ? 'Kaydediliyor...'
        : !user
            ? 'Tahmin için giriş yap'
            : !complete
                ? `İlk 11 için ${XI_SIZE - players.length} oyuncu daha`
                : entry ? (unchanged ? 'Tahmin kaydedildi' : 'Tahmini güncelle') : 'İlk 11 tahmini olarak kaydet';

    return (
        <section className="glass-panel flex flex-col gap-3 rounded-xl border border-white/5 p-4" aria-label="İlk 11 tahmini">
            <div className="flex items-start gap-3">
                <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                    <ClipboardList className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">İlk 11 Tahmini · Fenerbahçe - {opponent}</p>
                    <p className="text-[11px] text-slate-400">{status}</p>
                </div>
            </div>
            {!locked && (
                <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving || (Boolean(user) && (!complete || unchanged))}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 text-sm font-bold text-black transition-colors hover:bg-yellow-300 disabled:bg-white/10 disabled:text-slate-400"
                >
                    {user && unchanged && complete && <CheckCircle className="h-4 w-4" />}
                    {buttonLabel}
                </button>
            )}
            {!locked && missing.length > 0 && (
                <p className="text-xs text-yellow-200">Kadronda oynayamayacak oyuncu var: {missing.join(', ')}</p>
            )}
            {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
            <p className="text-[11px] text-slate-500">
                Her doğru oyuncu 1 puan · 9 ve üstü doğruya +2, 11'de 11'e +5 · Maçtan 75 dakika önce ya da ilk 11 açıklanınca kilitlenir
            </p>
        </section>
    );
};

export default XiPredictionPanel;
