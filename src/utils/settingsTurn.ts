/** A request that never ends must not keep the fan's own one waiting for good. */
const LONGEST_WAIT_MS = 5_000;

let last: Promise<unknown> = Promise.resolve();

/**
 * Both the settings and the silent device registration write the fan's choices
 * to the server. They take turns, so an older copy never arrives last. A turn
 * starts once `ready` resolves and ends with `done`.
 */
export const takeSettingsTurn = (): { ready: Promise<unknown>; done: () => void } => {
    const before = last;
    let done = () => {};
    last = new Promise<void>((resolve) => { done = resolve; });
    return { ready: before, done };
};

export const atMost = (work: Promise<unknown>, ms = LONGEST_WAIT_MS): Promise<unknown> => (
    Promise.race([work, new Promise((resolve) => setTimeout(resolve, ms))])
);
