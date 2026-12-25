import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Check, Ellipsis, Share, SquarePlus, type LucideIcon } from 'lucide-react';
import BottomSheet from './BottomSheet';
import CloseButton from './CloseButton';
import {
    clearInstallPrompt,
    dismissInstallNotice,
    finishInstallNotice,
    getInstallPrompt,
    getIosBrowser,
    isInstallNoticeQuiet,
    isStandaloneDisplayMode,
    subscribeInstallPrompt,
    type IosBrowser,
} from '../utils/installNotice';

const Step = ({ icon: Icon, children, hint }: { icon: LucideIcon; children: ReactNode; hint?: ReactNode }) => (
    <li className="install-step">
        <div className="min-w-0 flex-1">
            <p className="text-base leading-7 text-[var(--app-text)]">{children}</p>
            {hint && <p className="text-sm leading-snug text-[var(--app-muted)]">{hint}</p>}
        </div>
        <Icon className="mt-0.5 h-6 w-6 shrink-0 text-[var(--app-muted)]" strokeWidth={1.75} aria-hidden="true" />
    </li>
);

const IosSteps = ({ browser, onClose }: { browser: IosBrowser; onClose: () => void }) => (
    <BottomSheet title="Ana ekranına ekle" onClose={onClose}>
        <ol className="px-5 pb-3 [counter-reset:step]">
            {browser === 'safari' && (
                <Step icon={Ellipsis} hint="Bu düğme yoksa 2. adıma geç.">
                    Adres çubuğunun yanındaki <b>üç noktaya</b> dokun
                </Step>
            )}
            <Step icon={Share}><b>Paylaş</b>’a dokun</Step>
            <Step icon={SquarePlus} hint="Listenin aşağısında."><b>Ana Ekrana Ekle</b>’yi seç</Step>
            <Step icon={Check} hint="“Web Uygulaması Olarak Aç” görünüyorsa açık kalsın.">
                Sağ üstteki <b>Ekle</b>’ye dokun
            </Step>
        </ol>
    </BottomSheet>
);

/** Invites fans who use the site in a phone browser to add it to their home screen. */
const InstallNotice = () => {
    const installPrompt = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt);
    const [iosBrowser] = useState(getIosBrowser);
    const [hidden, setHidden] = useState(() => isStandaloneDisplayMode() || isInstallNoticeQuiet());
    const [showSteps, setShowSteps] = useState(false);

    if (hidden || (!installPrompt && !iosBrowser)) return null;

    const dismiss = () => {
        dismissInstallNotice();
        setHidden(true);
    };

    const install = async () => {
        if (!installPrompt) {
            setShowSteps(true);
            return;
        }
        try {
            await installPrompt.prompt();
            const { outcome } = await installPrompt.userChoice;
            if (outcome === 'accepted') finishInstallNotice();
            else dismissInstallNotice();
            setHidden(true);
        } catch (error) {
            console.error('Install prompt could not be opened:', error);
        } finally {
            // The browser lets each prompt open only once.
            clearInstallPrompt();
        }
    };

    return (
        <section className="install-notice page-row animate-fadeIn" aria-label="Ana ekrana ekle">
            <img src={`${import.meta.env.BASE_URL}pwa-192.png`} alt="" className="h-11 w-11 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold leading-snug text-[var(--app-text)]">Ana ekranına ekle</p>
                <p className="mt-0.5 text-[13px] leading-snug text-[var(--app-muted)]">
                    {iosBrowser ? 'Maç bildirimi de alırsın.' : 'Uygulama gibi açılır.'}
                </p>
            </div>
            <button
                type="button"
                onClick={() => void install()}
                className="min-h-11 shrink-0 rounded-2xl bg-yellow-400 px-4 text-sm font-bold text-black max-[359px]:px-3 transition-colors hover:bg-yellow-300"
            >
                {iosBrowser ? 'Nasıl?' : 'Ekle'}
            </button>
            <CloseButton onClick={dismiss} label="Ana ekrana ekleme uyarısını kapat" className="-ml-2 -mr-2" />
            {showSteps && iosBrowser && <IosSteps browser={iosBrowser} onClose={() => setShowSteps(false)} />}
        </section>
    );
};

export default InstallNotice;
