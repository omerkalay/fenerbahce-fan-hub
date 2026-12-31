import { useId } from 'react';
import { Crosshair, Crown, Eye, Flame, Gem, Heart, Lock, Rocket, Shield, Star, Target, Trophy, Zap, type LucideIcon } from 'lucide-react';

const BADGE_ICONS: Record<string, LucideIcon> = {
    'first-exact': Target,
    oracle: Eye,
    'streak-3': Flame,
    'streak-5': Zap,
    loyal: Heart,
    leader: Crown,
    'career-veteran': Shield,
    'career-legend': Star,
    'career-sniper': Crosshair,
    'career-record': Rocket,
    'career-hunter': Gem,
    'career-champion': Trophy
};

/** Badge icons that stand for a streak, shown with the streak count. */
export const StreakIcon = Flame;

interface PredictionBadgeIconProps {
    badgeId: string;
    earned?: boolean;
    size?: number;
    title?: string;
    count?: number;
}

const HEXAGON = 'M16 1.6 29 9v14L16 30.4 3 23V9Z';

/** Twelve-point rosette for career medals, so they read apart from season hexagons. */
const ROSETTE = Array.from({ length: 24 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 24 - Math.PI / 2;
    const radius = index % 2 === 0 ? 15 : 13.2;
    return `${(16 + radius * Math.cos(angle)).toFixed(2)},${(16 + radius * Math.sin(angle)).toFixed(2)}`;
}).join(' ');

/**
 * A gold hexagon medal with the badge's line icon, drawn to match the
 * site's gold-on-navy look. Locked badges are an outline with a lock.
 */
const PredictionBadgeIcon = ({ badgeId, earned = true, size = 40, title, count }: PredictionBadgeIconProps) => {
    const gradientId = useId();
    const Icon = BADGE_ICONS[badgeId] ?? Target;
    const career = badgeId.startsWith('career-');
    const iconSize = Math.round(size * (career ? 0.36 : 0.42));
    const iconColor = !earned ? 'text-slate-500' : career ? 'text-[#facc15]' : 'text-[#0c1430]';

    return (
        <span
            className="relative inline-flex shrink-0 items-center justify-center"
            style={{ width: size, height: size }}
            role={title ? 'img' : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : true}
            title={title}
        >
            <svg viewBox="0 0 32 32" width={size} height={size} className="absolute inset-0" aria-hidden="true">
                <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fde68a" />
                        <stop offset="55%" stopColor="#facc15" />
                        <stop offset="100%" stopColor="#b8860b" />
                    </linearGradient>
                </defs>
                {career ? (
                    <>
                        <defs>
                            <linearGradient id={`${gradientId}-navy`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#2a4fa8" />
                                <stop offset="100%" stopColor="#0c1430" />
                            </linearGradient>
                        </defs>
                        {earned ? (
                            <>
                                <polygon points={ROSETTE} fill={`url(#${gradientId})`} stroke="#8a6508" strokeWidth="0.8" strokeLinejoin="round" />
                                <circle cx="16" cy="16" r="10.4" fill={`url(#${gradientId}-navy)`} stroke="#fde68a" strokeWidth="0.9" />
                            </>
                        ) : (
                            <polygon points={ROSETTE} fill="currentColor" fillOpacity="0.04" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" strokeLinejoin="round" strokeDasharray="2.5 2" />
                        )}
                    </>
                ) : earned ? (
                    <>
                        <path d={HEXAGON} fill={`url(#${gradientId})`} stroke="#8a6508" strokeWidth="1" strokeLinejoin="round" />
                        <path d="M16 4.6 26.4 10.5v11L16 27.4 5.6 21.5v-11Z" fill="none" stroke="#0c1430" strokeOpacity="0.28" strokeWidth="0.8" strokeLinejoin="round" />
                    </>
                ) : (
                    <path d={HEXAGON} fill="currentColor" fillOpacity="0.04" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" strokeLinejoin="round" strokeDasharray="2.5 2" />
                )}
            </svg>
            <Icon
                className={`relative ${iconColor}`}
                style={{ width: iconSize, height: iconSize }}
                strokeWidth={earned ? 2.4 : 2}
                aria-hidden="true"
            />
            {earned && count != null && count > 1 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0c1430] px-1 text-[0.5625rem] font-black text-yellow-300 ring-1 ring-yellow-400/60">
                    {count}x
                </span>
            )}
            {!earned && (
                <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900 text-slate-400 ring-1 ring-white/10">
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                </span>
            )}
        </span>
    );
};

export default PredictionBadgeIcon;
