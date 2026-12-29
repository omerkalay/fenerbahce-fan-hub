import type { ReactNode } from 'react';
import BottomSheet from './BottomSheet';
import PredictionBadgeIcon from './PredictionBadgeIcon';
import { useFanProfile } from '../hooks/useFanProfile';
import { formatHitRate } from '../utils/fanProfile';
import { formatMonthKey } from '../utils/predictions';
import { formatSeasonLabel } from '../utils/seasons';
import { formatPoints } from '../utils/xiPredictions';

const Figure = ({ label, value }: { label: string; value: string | null }) => (
    <div className="min-w-0 flex-1 text-center">
        <dd className="text-2xl font-bold tabular-nums text-[var(--app-text)]">
            {value ?? <span className="mx-auto block h-8 w-8 animate-pulse rounded bg-[var(--app-wash-strong)]" />}
        </dd>
        <dt className="mt-0.5 text-xs text-[var(--app-muted)]">{label}</dt>
    </div>
);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--app-border)] py-3 text-sm last:border-0">
        <dt className="text-[var(--app-text-soft)]">{label}</dt>
        <dd className="shrink-0 font-bold tabular-nums text-[var(--app-text)]">{children}</dd>
    </div>
);

interface FanProfileSheetProps {
    uid: string;
    /** The short public name from the table, never the account name. */
    name: string;
    seasonStartYear: number;
    onClose: () => void;
}

/** A fan's season in the prediction league: totals and badges, no single predictions. */
const FanProfileSheet = ({ uid, name, seasonStartYear, onClose }: FanProfileSheetProps) => {
    const { state, profile, bestMonth, careerBadges, titles } = useFanProfile(uid, seasonStartYear);
    const badges = [...(profile?.badges ?? []), ...careerBadges];
    const subtitle = [
        formatSeasonLabel(seasonStartYear),
        profile?.rank ? `Genel sıralamada ${profile.rank}.` : null
    ].filter(Boolean).join(' · ');

    return (
        <BottomSheet title={name} subtitle={subtitle} onClose={onClose}>
            <div className="px-5 pb-3">
                {state === 'error' ? (
                    <p className="py-3 text-center text-sm text-[var(--app-muted)]">Profil yüklenemedi.</p>
                ) : (
                    <dl className="flex py-2">
                        <Figure label="Puan" value={profile && formatPoints(profile.points)} />
                        <Figure label="İsabet" value={profile && formatHitRate(profile)} />
                        <Figure label="Seri" value={profile && String(profile.streak)} />
                    </dl>
                )}

                {profile && (
                    <>
                        <dl className="mt-3 border-t border-[var(--app-border)] empty:hidden">
                            {profile.parts.score > 0 && <Row label="Skor tahminlerinden">{profile.parts.score} puan</Row>}
                            {profile.parts.xi > 0 && <Row label="İlk 11 tahminlerinden">{formatPoints(profile.parts.xi)} puan</Row>}
                            {profile.parts.finalRank > 0 && <Row label="Sezon sonu tahmininden">{profile.parts.finalRank} puan</Row>}
                            {profile.full && profile.played > 0 && (
                                <Row label="Bilinen sonuç">{profile.known} <span className="text-xs font-normal text-[var(--app-muted)]">/ {profile.played} maç</span></Row>
                            )}
                            {profile.exact > 0 && <Row label="Tam skor">{profile.exact}</Row>}
                            {profile.bestStreak >= 2 && <Row label="En uzun seri">{profile.bestStreak} maç</Row>}
                            {profile.xiAverage !== null && (
                                <Row label="İlk 11 ortalaması">{formatPoints(Math.round(profile.xiAverage * 10) / 10)} <span className="text-xs font-normal text-[var(--app-muted)]">/ 11 oyuncu</span></Row>
                            )}
                            {profile.full && bestMonth && (
                                <Row label="En iyi ay">{formatMonthKey(bestMonth.key)} <span className="text-xs font-normal text-[var(--app-muted)]">({formatPoints(bestMonth.points)} puan)</span></Row>
                            )}
                        </dl>

                        <section className="mt-4" aria-label="Rozetler">
                            <h3 className="text-base font-bold text-[var(--app-text)]">Rozetler</h3>
                            {badges.length > 0 ? (
                                <ul className="mt-3 grid grid-cols-4 gap-x-2 gap-y-4">
                                    {badges.map((badge) => (
                                        <li key={badge.id} className="flex flex-col items-center text-center" title={badge.description}>
                                            <PredictionBadgeIcon badgeId={badge.id} size={44} count={badge.id === 'career-champion' ? titles : undefined} />
                                            <p className="mt-1.5 text-xs font-semibold leading-tight text-[var(--app-text-soft)]">{badge.label}</p>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="mt-1 text-xs text-[var(--app-muted)]">Henüz rozet yok. İlk tam skorla Nokta Atışı gelir.</p>
                            )}
                        </section>
                    </>
                )}

                <p className="mt-5 text-xs leading-relaxed text-[var(--app-subtle)]">Tek tek tahminleri sahibi ve site yöneticisi görür.</p>
            </div>
        </BottomSheet>
    );
};

export default FanProfileSheet;
