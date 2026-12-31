import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { createAdminFanPoll, type AdminFanPollDuration, type AdminFanPollResult } from '../services/admin';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import { errorText } from '../utils/errorText';

const QUESTION_MAX_LENGTH = 100;
const OPTION_MAX_LENGTH = 40;
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;
const DURATIONS: Array<{ id: AdminFanPollDuration; label: string }> = [
    { id: 'day', label: '1 gün' },
    { id: 'week', label: '1 hafta' },
    { id: 'month', label: '1 ay' }
];

interface FanPollComposerProps {
    onClose: () => void;
    onStarted: (result: AdminFanPollResult) => void;
}

const FanPollComposer = ({ onClose, onStarted }: FanPollComposerProps) => {
    const [question, setQuestion] = useState('');
    const [options, setOptions] = useState(['', '']);
    const [duration, setDuration] = useState<AdminFanPollDuration>('week');
    const [notify, setNotify] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useBodyScrollLock(true);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const filledOptions = options.map((option) => option.trim()).filter(Boolean);
    const hasDuplicate = new Set(filledOptions.map((option) => option.toLocaleLowerCase('tr-TR'))).size !== filledOptions.length;
    const canSubmit = !submitting && Boolean(question.trim()) && filledOptions.length >= MIN_OPTIONS && !hasDuplicate;

    const handleSubmit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError(null);
        try {
            onStarted(await createAdminFanPoll({ question: question.trim(), options: filledOptions, duration, notify }));
        } catch (submitError) {
            setError(errorText(submitError, 'Anket başlatılamadı.'));
            setSubmitting(false);
        }
    };

    // A stray tap or pull must not throw away what is already written; the X still closes.
    const hasDraft = Boolean(question.trim()) || filledOptions.length > 0;

    return (
        <ModalViewport
            onClose={onClose}
            pullToClose={!hasDraft}
            className="settings-backdrop fixed inset-0 flex items-end justify-center z-[100] animate-fadeIn sm:items-center"
            onMouseDown={hasDraft ? undefined : onClose}
        >
            <div
                className="settings-dialog share-composer w-full max-w-md animate-slideUp"
                role="dialog"
                aria-modal="true"
                aria-labelledby="fan-poll-composer-title"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <div className="settings-header">
                    <h2 id="fan-poll-composer-title">Yeni anket</h2>
                    <CloseButton onClick={onClose} label="Anket ekranını kapat" className="-my-2 -mr-3" />
                </div>

                <div className="share-composer-body">
                    <label className="share-composer-caption">
                        <span>Soru</span>
                        <input
                            type="text"
                            value={question}
                            maxLength={QUESTION_MAX_LENGTH}
                            onChange={(event) => setQuestion(event.target.value)}
                            placeholder="Örneğin: Ocakta hangi mevkiye transfer şart?"
                        />
                    </label>

                    <div className="share-composer-caption" role="group" aria-label="Seçenekler">
                        <span>Seçenekler</span>
                        <div className="fan-poll-options">
                            {options.map((option, index) => (
                                <div key={index}>
                                    <input
                                        type="text"
                                        value={option}
                                        maxLength={OPTION_MAX_LENGTH}
                                        onChange={(event) => setOptions(options.map((value, position) => (position === index ? event.target.value : value)))}
                                        placeholder={`${index + 1}. seçenek`}
                                        aria-label={`${index + 1}. seçenek`}
                                    />
                                    {options.length > MIN_OPTIONS && (
                                        <button type="button" onClick={() => setOptions(options.filter((_, position) => position !== index))} aria-label={`${index + 1}. seçeneği sil`}>
                                            <X className="h-4 w-4" aria-hidden="true" />
                                        </button>
                                    )}
                                </div>
                            ))}
                            {options.length < MAX_OPTIONS && (
                                <button type="button" className="fan-poll-add" onClick={() => setOptions([...options, ''])}>
                                    <Plus className="h-4 w-4" aria-hidden="true" />
                                    Seçenek ekle
                                </button>
                            )}
                        </div>
                    </div>
                    {hasDuplicate && <p role="alert" className="share-composer-error">İki seçenek aynı olamaz.</p>}

                    <div className="share-composer-caption" role="group" aria-label="Süre">
                        <span>Süre</span>
                        <div className="fan-poll-durations">
                            {DURATIONS.map(({ id, label }) => (
                                <button key={id} type="button" aria-pressed={duration === id} onClick={() => setDuration(id)}>{label}</button>
                            ))}
                        </div>
                        <small>Süre dolunca anket kendiliğinden kapanır, sonucu 3 gün daha görünür.</small>
                    </div>
                    {error && <p role="alert" className="share-composer-error">{error}</p>}
                </div>

                <label className={`notify-option ${notify ? 'is-selected' : ''}`}>
                    <input type="checkbox" className="notify-input" checked={notify} onChange={() => setNotify((value) => !value)} />
                    <span className="notify-check" aria-hidden="true">
                        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 10.5l4 4 8-8" />
                        </svg>
                    </span>
                    <span className="notify-copy">
                        <strong>Bildirim gönder</strong>
                        <small>Kapalıysa sadece ana ekranda görünür</small>
                    </span>
                </label>

                <button type="button" className="notify-button notify-button-primary w-full" disabled={!canSubmit} onClick={() => void handleSubmit()}>
                    {submitting ? 'Başlatılıyor...' : 'Anketi başlat'}
                </button>
            </div>
        </ModalViewport>
    );
};

export default FanPollComposer;
