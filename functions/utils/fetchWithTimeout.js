/** Default timeout in milliseconds */
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Wrapper around fetch that aborts if the request exceeds `timeoutMs`. The
 * limit covers reading the body too, so a source that stalls halfway cannot
 * hold up a run.
 */
const fetchWithTimeout = (url, init, timeoutMs = DEFAULT_TIMEOUT_MS) => (
    fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
);

module.exports = { fetchWithTimeout };
