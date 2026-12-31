import type { ReactNode } from 'react';
import type { AdminFan, AdminFanNotification, AdminFanQuestion } from '../../services/admin';
import { formatAdminTime } from '../../utils/adminTime';
import { NOTIFICATION_LABELS } from '../../utils/notificationLabels';
import BottomSheet from '../BottomSheet';
import PlayerImage from '../PlayerImage';

const NOTIFICATION_KEYS = Object.keys(NOTIFICATION_LABELS) as AdminFanNotification[];

/** Somebody who answered and closed the account afterwards. */
const GONE_FAN = { name: 'Silinmiş hesap', photoURL: null };

export const FanFace = ({ fan }: { fan: Pick<AdminFan, 'name' | 'photoURL'> }) => (
    <span className="notification-face">
        <PlayerImage
            src={fan.photoURL}
            alt=""
            className="h-full w-full object-cover"
            fallback={<span>{fan.name.slice(0, 1).toLocaleUpperCase('tr-TR')}</span>}
        />
    </span>
);

export const Block = ({ title, count, children }: { title: string; count?: number; children: ReactNode }) => (
    <section className="border-t border-[var(--app-border)] px-5 py-4 first:border-t-0 first:pt-1">
        <h3 className="flex items-baseline justify-between gap-3 text-base font-bold text-[var(--app-text)]">
            <span className="min-w-0">{title}</span>
            {count !== undefined && <span className="shrink-0 text-sm tabular-nums text-[var(--app-muted)]">{count}</span>}
        </h3>
        {children}
    </section>
);

const Muted = ({ children }: { children: ReactNode }) => <p className="mt-1 text-sm text-[var(--app-muted)]">{children}</p>;

/** One row of a list; without a fan it stands for a closed account. */
export const Person = ({ fan = GONE_FAN, note, children }: { fan?: Pick<AdminFan, 'name' | 'photoURL'>; note?: string; children?: ReactNode }) => (
    <li className="flex items-center gap-3 py-1.5">
        <FanFace fan={fan} />
        <span className="min-w-0 flex-1">
            <strong className="block truncate text-sm font-semibold text-[var(--app-text)]">{fan.name}</strong>
            {children}
        </span>
        {note && <span className="shrink-0 text-xs text-[var(--app-muted)]">{note}</span>}
    </li>
);

/** Who chose what in one poll or prediction. */
export const AdminQuestionSheet = ({ question, fans, onClose }: {
    question: AdminFanQuestion;
    fans: AdminFan[];
    onClose: () => void;
}) => {
    const findFan = (id: string) => fans.find((fan) => fan.id === id) || GONE_FAN;
    const subtitle = [
        question.match,
        question.closesAt ? `${formatAdminTime(question.closesAt)} kapanır` : null,
        `${question.total} kişi`
    ].filter(Boolean).join(' · ');

    return (
        <BottomSheet title={question.kind === 'poll' ? 'Anket' : question.title} subtitle={subtitle} onClose={onClose}>
            {/* A poll's question can be longer than the one line of a window title. */}
            {question.kind === 'poll' && <p className="px-5 pb-4 text-sm text-[var(--app-text-soft)]">{question.title}</p>}
            {question.kind === 'xi' ? (
                <ul className="px-5">
                    {question.groups.flatMap(({ label, people }) => people.map(({ id, note }) => (
                        <Person key={id} fan={findFan(id)} note={note}>
                            <span className="block text-xs leading-relaxed text-[var(--app-muted)]">{label}</span>
                        </Person>
                    )))}
                </ul>
            ) : question.groups.map(({ label, people }) => (
                <Block key={label} title={label} count={people.length}>
                    {people.length > 0 && (
                        <ul className="mt-2">
                            {people.map(({ id, note }) => <Person key={id} fan={findFan(id)} note={note} />)}
                        </ul>
                    )}
                </Block>
            ))}
        </BottomSheet>
    );
};

/** Who has one notification on. People without a device get none, so they are left out. */
export const AdminNotificationSheet = ({ option, fans, onClose }: {
    option: AdminFanNotification;
    fans: AdminFan[];
    onClose: () => void;
}) => {
    const reachable = fans.filter((fan) => fan.hasDevice);
    const on = reachable.filter((fan) => fan.notifications.includes(option));
    const off = reachable.filter((fan) => !fan.notifications.includes(option));
    return (
        <BottomSheet title={NOTIFICATION_LABELS[option]} onClose={onClose}>
            {([['Açık', on], ['Kapalı', off]] as const).map(([title, people]) => (
                <Block key={title} title={title} count={people.length}>
                    {people.length > 0 && <ul className="mt-2">{people.map((fan) => <Person key={fan.id} fan={fan} />)}</ul>}
                </Block>
            ))}
        </BottomSheet>
    );
};

/** One fan: notifications, votes and predictions. */
export const AdminFanSheet = ({ fan, questions, onClose }: {
    fan: AdminFan;
    questions: AdminFanQuestion[];
    onClose: () => void;
}) => {
    const answers = questions.flatMap((question) => question.groups.flatMap(({ label, people }) => people
        .filter(({ id }) => id === fan.id)
        .map(({ note }) => ({ question, label, note }))));
    const subtitle = [
        fan.lastSeenAt ? `Son giriş ${formatAdminTime(fan.lastSeenAt)}` : null,
        fan.joinedAt ? `Kayıt ${new Date(fan.joinedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}` : null
    ].filter(Boolean).join(' · ');
    const off = NOTIFICATION_KEYS.filter((key) => !fan.notifications.includes(key));

    return (
        <BottomSheet title={fan.name} subtitle={subtitle} icon={<FanFace fan={fan} />} onClose={onClose}>
            <Block title="Oyları ve tahminleri">
                {answers.length === 0 && <Muted>Şu an kayıtlı oyu ya da tahmini yok.</Muted>}
                <dl>
                    {answers.map(({ question, label, note }) => (
                        <div key={question.id} className={`border-b border-[var(--app-border)] py-2.5 last:border-0 ${question.kind === 'xi' ? '' : 'flex items-center justify-between gap-4'}`}>
                            <dt className="min-w-0 text-sm text-[var(--app-text-soft)]">
                                {question.title}
                                {question.match && <span className="block text-xs text-[var(--app-muted)]">{question.match}</span>}
                            </dt>
                            {question.kind === 'xi' ? (
                                <dd className="mt-1 text-sm leading-relaxed text-[var(--app-text)]">
                                    {label}{note && <span className="text-xs text-[var(--app-muted)]"> · {note}</span>}
                                </dd>
                            ) : (
                                <dd className="max-w-[50%] shrink-0 text-right text-sm font-bold text-[var(--app-text)]">
                                    {label}
                                    {note && <span className="block text-xs font-normal text-[var(--app-muted)]">{note}</span>}
                                </dd>
                            )}
                        </div>
                    ))}
                </dl>
            </Block>

            <Block title="Bildirimleri">
                {!fan.hasDevice ? <Muted>Kayıtlı cihazı yok, bildirim almıyor.</Muted> : (
                    <dl className="mt-1 space-y-2 text-sm leading-relaxed">
                        {([['Açık', NOTIFICATION_KEYS.filter((key) => fan.notifications.includes(key))], ['Kapalı', off]] as const)
                            .filter(([, keys]) => keys.length > 0)
                            .map(([title, keys]) => (
                                <div key={title} className="flex gap-3">
                                    <dt className="w-14 shrink-0 text-[var(--app-muted)]">{title}</dt>
                                    <dd className={title === 'Açık' ? 'text-[var(--app-text)]' : 'text-[var(--app-muted)]'}>
                                        {keys.map((key) => NOTIFICATION_LABELS[key]).join(', ')}
                                    </dd>
                                </div>
                            ))}
                    </dl>
                )}
            </Block>

            {fan.history.length > 0 && (
                <Block title="Önceki tahminleri">
                    <ul>
                        {fan.history.map((entry) => (
                            <li key={entry.matchId} className="flex items-center justify-between gap-4 border-b border-[var(--app-border)] py-2.5 last:border-0">
                                <span className="min-w-0 text-sm text-[var(--app-text-soft)]">
                                    <span className="block truncate">{entry.match}</span>
                                    <span className="block text-xs text-[var(--app-muted)]">
                                        {[
                                            entry.result && `Maç ${entry.result} bitti`,
                                            entry.xiCorrect !== null && `ilk 11'de ${entry.xiCorrect} doğru`
                                        ].filter(Boolean).join(' · ')}
                                    </span>
                                </span>
                                {entry.score && (
                                    <span className="shrink-0 text-right text-sm font-bold tabular-nums text-[var(--app-text)]">
                                        {entry.score}
                                        <span className="block text-xs font-normal text-[var(--app-muted)]">{entry.points} puan</span>
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                </Block>
            )}
        </BottomSheet>
    );
};
