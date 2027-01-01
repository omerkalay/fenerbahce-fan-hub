import { RefreshCw } from 'lucide-react';
import type { AdminLineupDetail } from '../../services/admin';
import type { AdminLineupSettings, FormationDraft, MatchData, PublishedMatchLineups } from '../../types';
import { formatAdminTime } from '../../utils/adminTime';
import { localizeTeamName } from '../../utils/localize';
import FormationBuilder from '../FormationBuilder';
import MatchLineups from '../MatchLineups';
import PillSelect from '../PillSelect';
import { ADMIN_BUTTON, ADMIN_PRIMARY_BUTTON, AdminConfirmButton, AdminSection, AdminSwitch } from './AdminUi';

interface AdminLineupPanelProps {
    matches: MatchData[];
    selectedMatchId: string;
    detail: AdminLineupDetail | null;
    settings: AdminLineupSettings;
    preview: PublishedMatchLineups | null;
    isPublished: boolean;
    draft: FormationDraft | null;
    editorOpen: boolean;
    busy: boolean;
    refreshing: boolean;
    onSelectMatch: (matchId: string) => void;
    onSettingsChange: (settings: AdminLineupSettings) => void;
    onRefresh: () => void;
    onEditorOpenChange: (open: boolean) => void;
    onDraftChange: (draft: FormationDraft | null) => void;
    onSaveDraft: () => void;
    onPublish: (mode: 'detected' | 'manual') => void;
    onRelease: () => void;
    onUnpublish: () => void;
}

const describeStatus = (detail: AdminLineupDetail | null, isPublished: boolean): string => {
    if (isPublished) return 'Kadro sitede yayında';
    if (detail?.detection?.status === 'ready') return 'Kadro geldi, yayınlanmadı';
    if (detail?.detection?.status === 'observing') return 'Kadro geldi, kontrol ediliyor';
    return 'Kadro henüz açıklanmadı';
};

const describeNotification = (notification: AdminLineupDetail['notification']): string | null => {
    if (notification?.status === 'accepted') {
        const time = formatAdminTime(notification.acceptedAt);
        return `Bildirim gitti${time ? `: ${time}` : ''}`;
    }
    if (notification?.status === 'failed') return 'Bildirim gönderilemedi';
    if (notification?.status === 'sending') return 'Bildirim gönderiliyor';
    return null;
};

/** The first eleven of one match: what is live, the automatic rules and a hand-made lineup. */
const AdminLineupPanel = ({
    matches,
    selectedMatchId,
    detail,
    settings,
    preview,
    isPublished,
    draft,
    editorOpen,
    busy,
    refreshing,
    onSelectMatch,
    onSettingsChange,
    onRefresh,
    onEditorOpenChange,
    onDraftChange,
    onSaveDraft,
    onPublish,
    onRelease,
    onUnpublish
}: AdminLineupPanelProps) => {
    const lastCheck = formatAdminTime(detail?.detection?.lastSeenAt);
    const notes = [
        describeNotification(detail?.notification || null),
        detail?.manualLocked ? 'Bu maçta otomatik yayın kapalı' : null,
        lastCheck ? `ESPN’e son bakış: ${lastCheck}` : null
    ].filter(Boolean);
    const canPublishDetected = detail?.detection?.status === 'ready';

    return (
        <>
            <section className="page-section !border-t-0">
                <PillSelect label="Maç" value={selectedMatchId} onChange={onSelectMatch}>
                    {matches.map((match) => (
                        <option key={match.id} value={match.id} className="bg-[#040919] text-white">{localizeTeamName(match.homeTeam.name)} - {localizeTeamName(match.awayTeam.name)}</option>
                    ))}
                </PillSelect>
                <div className="mt-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="flex items-center gap-2.5 text-lg font-bold leading-tight text-[var(--app-text)]">
                            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${isPublished ? 'bg-emerald-400' : 'bg-slate-500'}`} aria-hidden="true" />
                            {describeStatus(detail, isPublished)}
                        </p>
                        {notes.map((note) => <p key={note} className="mt-1 text-xs text-[var(--app-muted)]">{note}</p>)}
                    </div>
                    <button
                        type="button"
                        aria-label="İlk 11 durumunu yenile"
                        disabled={busy || refreshing || !selectedMatchId}
                        onClick={onRefresh}
                        className="icon-button flex"
                    >
                        <RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                    </button>
                </div>
            </section>

            {preview?.lineups && !editorOpen && (
                <section className="page-section">
                    <MatchLineups
                        lineups={preview.lineups}
                        homeTeamName={preview.homeTeam.name}
                        awayTeamName={preview.awayTeam.name}
                        matchId={preview.matchId}
                    />
                </section>
            )}

            {editorOpen && (
                <AdminSection title="Kadroyu kendin kur" hint="Sahadaki + işaretine dokunup oyuncu seç.">
                    <div className="mt-3 [&>div]:!h-auto [&>div]:!pb-0">
                        <FormationBuilder adminMode initialDraft={detail?.draft || null} onDraftChange={onDraftChange} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" disabled={busy || !draft} onClick={onSaveDraft} className={ADMIN_BUTTON}>Taslağı kaydet</button>
                        <button type="button" disabled={busy || draft?.players.length !== 11} onClick={() => onPublish('manual')} className={ADMIN_PRIMARY_BUTTON}>Bu kadroyu yayınla</button>
                    </div>
                </AdminSection>
            )}

            {(preview || detail?.manualLocked) && (
                <section className="page-section grid gap-2">
                    {canPublishDetected && (
                        <button type="button" disabled={busy} onClick={() => onPublish('detected')} className={isPublished ? ADMIN_BUTTON : ADMIN_PRIMARY_BUTTON}>
                            ESPN kadrosunu yayınla
                        </button>
                    )}
                    {preview && (
                        <button type="button" disabled={busy} onClick={() => onEditorOpenChange(!editorOpen)} className={ADMIN_BUTTON}>
                            {editorOpen ? 'Kadroya geri dön' : 'Kadroyu kendin kur'}
                        </button>
                    )}
                    {detail?.manualLocked && (
                        <button type="button" disabled={busy} onClick={onRelease} className={ADMIN_BUTTON}>Bu maçta otomatiğe dön</button>
                    )}
                    {isPublished && (
                        <AdminConfirmButton
                            label="Kadroyu siteden kaldır"
                            question="Kadro siteden hemen kalkar, bildirim gitmez."
                            confirmLabel="Evet, kaldır"
                            disabled={busy}
                            className="min-h-11 w-full text-sm font-semibold text-red-300 disabled:opacity-40"
                            onConfirm={onUnpublish}
                        />
                    )}
                </section>
            )}

            <AdminSection title="Otomatik" hint="Bütün maçlar için geçerli olur.">
                <AdminSwitch
                    label="Kadroyu otomatik yayınla"
                    hint="ESPN kadroyu açıklayınca sitede görünür"
                    checked={settings.autoPublishLineups}
                    disabled={busy}
                    onChange={(checked) => onSettingsChange({
                        autoPublishLineups: checked,
                        autoPushLineups: checked ? settings.autoPushLineups : false
                    })}
                />
                <AdminSwitch
                    label="Bildirim de gönder"
                    hint="Kadro yayınlanınca taraftara bildirim gider"
                    checked={settings.autoPushLineups}
                    disabled={busy || !settings.autoPublishLineups}
                    onChange={(checked) => onSettingsChange({ ...settings, autoPushLineups: checked })}
                />
            </AdminSection>
        </>
    );
};

export default AdminLineupPanel;
