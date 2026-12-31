import { useEffect, useRef, useState } from 'react';
import {
    ArrowLeftRight, BarChart3, Bell, CalendarDays, CircleX, Flag, Image, Megaphone, Settings, Star, Target, TrendingDown, Trophy, UserX, Users, type LucideIcon,
} from 'lucide-react';
import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import MatchEventIcon from './MatchEventIcon';
import TeamLogo from './TeamLogo';
import { useAuth } from '../contexts/authContextDef';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import useNotificationFeed from '../hooks/useNotificationFeed';
import { openAppLink } from '../utils/appLinks';
import { formatFeedAge, resolveFeedTarget, type FeedItem, type FeedKind } from '../utils/notificationFeed';

const ICONS: Record<Exclude<FeedKind, 'goal' | 'nationalGoal' | 'redcard'>, LucideIcon> = {
    disallowed: CircleX,
    fulltime: Flag,
    lineup: Users,
    motm: Star,
    poll: BarChart3,
    share: Image,
    predictor: Trophy,
    prediction: Target,
    matchday: CalendarDays,
    announcement: Megaphone,
    rival: TrendingDown,
    squad: UserX,
    transfer: ArrowLeftRight,
};

/** Goals and rivals' results carry the team's crest; everything else a plain icon. */
const FeedIcon = ({ item: { kind, teamId } }: { item: FeedItem }) => {
    if (teamId) return <TeamLogo teamId={teamId} name="" wrapperClassName="h-8 w-8" />;
    if (kind === 'goal' || kind === 'nationalGoal') return <MatchEventIcon event={{ isGoal: true }} className="h-7 w-7" />;
    if (kind === 'redcard') return <MatchEventIcon event={{ isRedCard: true }} className="h-6 w-6" />;
    // A kind added by a newer server than this page still gets an icon.
    const Icon = ICONS[kind] ?? Megaphone;
    return <Icon className="h-[26px] w-[26px]" strokeWidth={1.9} aria-hidden="true" />;
};

interface FeedRowProps {
    item: FeedItem;
    now: number;
    unread: boolean;
    onOpen: (url: string | null) => void;
}

const FeedRow = ({ item, now, unread, onOpen }: FeedRowProps) => {
    const target = resolveFeedTarget(item, now);
    const content = (
        <>
            <span className="feed-row-icon"><FeedIcon item={item} /></span>
            <span className="feed-row-copy">
                <strong>{item.title}</strong>
                {item.body && <small>{item.body}</small>}
            </span>
            <span className="feed-row-side">
                <span>{formatFeedAge(item.at, now)}</span>
                {unread && <span className="feed-dot" role="img" aria-label="Yeni" />}
            </span>
        </>
    );
    return target.external
        ? <a className="feed-row" href={target.url} target="_blank" rel="noopener noreferrer" onClick={() => onOpen(null)}>{content}</a>
        : <button type="button" className="feed-row" onClick={() => onOpen(target.url)}>{content}</button>;
};

interface NotificationCenterProps {
    /** Shows the home screen before a row's own link is opened. */
    onGoHome: () => void;
}

/** The bell in the header with the number of unread rows, and the "Bildirimler" list it opens. */
const NotificationCenter = ({ onGoHome }: NotificationCenterProps) => {
    const { user } = useAuth();
    const { items, now, unreadIds, markRead } = useNotificationFeed();
    const [open, setOpen] = useState(false);
    /** Rows that were unread when the list was opened keep their dot while it is open. */
    const [newIds, setNewIds] = useState<ReadonlySet<string>>(new Set());
    const buttonRef = useRef<HTMLButtonElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);

    useBodyScrollLock(open);

    // Also runs for news that arrives while the list is open.
    useEffect(() => {
        if (!open || unreadIds.length === 0) return;
        setNewIds((current) => new Set([...current, ...unreadIds]));
        markRead();
    }, [markRead, open, unreadIds]);

    useEffect(() => {
        if (open) closeRef.current?.focus();
    }, [open]);

    const close = () => {
        setOpen(false);
        setNewIds(new Set());
        buttonRef.current?.focus({ preventScroll: true });
    };

    const openSettings = () => {
        close();
        openAppLink('?ayar=bildirim');
    };

    const handleOpen = (url: string | null) => {
        close();
        if (!url) return;
        onGoHome();
        openAppLink(url);
    };

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                className={`feed-bell bg-white/5 text-slate-400 transition-colors duration-300 hover:bg-white/10 hover:text-yellow-400 ${user ? 'ring-2 ring-yellow-400/60 text-yellow-400/80' : ''}`}
                title="Bildirimler"
                onClick={() => setOpen(true)}
                aria-label={unreadIds.length > 0 ? `Bildirimler, ${unreadIds.length} yeni` : 'Bildirimler'}
            >
                <Bell className="h-5 w-5" strokeWidth={user ? 2 : 1.5} aria-hidden="true" />
                {unreadIds.length > 0 && <span className="feed-count" aria-hidden="true">{Math.min(unreadIds.length, 9)}</span>}
            </button>

            {open && (
                <ModalViewport
                    onClose={close}
                    className="settings-backdrop settings-screen-viewport fixed inset-0 flex items-center justify-center z-[100] animate-fadeIn"
                    onMouseDown={close}
                >
                    <div
                        className="settings-screen w-full max-w-md"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="feed-title"
                        onMouseDown={(event) => event.stopPropagation()}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') close();
                            if (event.key !== 'Tab') return;
                            const targets = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, a'));
                            const edge = event.shiftKey ? targets[0] : targets[targets.length - 1];
                            if (document.activeElement !== edge) return;
                            event.preventDefault();
                            (event.shiftKey ? targets[targets.length - 1] : targets[0]).focus();
                        }}
                    >
                        <div className="settings-screen-header">
                            <h2 id="feed-title">Bildirimler</h2>
                            <button type="button" onClick={openSettings} className="icon-button ml-auto" aria-label="Bildirim ayarları" title="Bildirim ayarları">
                                <Settings size={20} aria-hidden="true" />
                            </button>
                            <CloseButton ref={closeRef} onClick={close} label="Bildirimleri kapat" className="-ml-2" />
                        </div>
                        <div className="settings-page">
                            {items.length === 0 ? (
                                <p className="settings-description settings-page-note">
                                    Şu an yeni bir şey yok. {user ? 'Golleri, kadroları, anketleri ve paylaşımları' : 'Golleri, kadroları ve anketleri'} burada görürsün.
                                </p>
                            ) : items.map((item) => (
                                <FeedRow key={item.id} item={item} now={now} unread={newIds.has(item.id)} onOpen={handleOpen} />
                            ))}
                        </div>
                    </div>
                </ModalViewport>
            )}
        </>
    );
};

export default NotificationCenter;
