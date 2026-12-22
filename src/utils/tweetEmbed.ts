interface TwitterWidgets {
    createTweet: (id: string, target: HTMLElement, options: Record<string, unknown>) => Promise<HTMLElement | undefined>;
}

interface TwitterWindow {
    twttr?: { widgets?: TwitterWidgets; ready?: (callback: (api: { widgets: TwitterWidgets }) => void) => void };
}

const WIDGETS_URL = 'https://platform.x.com/widgets.js';
let loading: Promise<TwitterWidgets> | null = null;

export const getTweetId = (url: string): string | null => (
    url.match(/^https:\/\/x\.com\/\w+\/status\/(\d+)/)?.[1] ?? null
);

/** Loads X's embed script once, and only when a fan opens a shared tweet. */
const loadWidgets = (): Promise<TwitterWidgets> => {
    loading ??= new Promise<TwitterWidgets>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = WIDGETS_URL;
        script.async = true;
        script.onload = () => {
            const api = (window as TwitterWindow).twttr;
            if (api?.ready) api.ready(({ widgets }) => resolve(widgets));
            else reject(new Error('X embed is unavailable'));
        };
        script.onerror = () => {
            script.remove();
            reject(new Error('X embed could not be loaded'));
        };
        document.head.appendChild(script);
    }).catch((error) => {
        loading = null;
        throw error;
    });
    return loading;
};

/** Draws the real tweet into `target`; resolves to false when X doesn't show it. */
export const renderTweet = async (tweetId: string, target: HTMLElement): Promise<boolean> => {
    const widgets = await loadWidgets();
    return Boolean(await widgets.createTweet(tweetId, target, {
        theme: 'dark',
        lang: 'tr',
        dnt: true,
        conversation: 'none',
        align: 'center'
    }));
};
