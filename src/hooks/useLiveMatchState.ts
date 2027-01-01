import { useState, useCallback, useEffect, useRef } from 'react';
import { BACKEND_URL } from '../services/api';
import { isDomesticCup } from '../utils/liveTeam';
import { isLiveMatchForScheduledMatch } from '../utils/matchIdentity';
import type { MatchData, LiveMatchState, LiveMatchData, CachedMatchPayload } from '../types';

const hasStarted = (match: MatchData | null | undefined): boolean => Boolean(
  match?.startTimestamp && match.startTimestamp * 1000 <= Date.now()
);
/** One missed update is normal; a score this old deserves a warning. */
const OLD_SCORE_MS = 2 * 60_000;
const POLL_MS = 30_000;
/** A phone that wakes up often loses its first request, so an old score is asked for again soon. */
const QUICK_RETRY_MS = 4_000;
/** A request older than this when the page comes back was frozen with the phone. */
const FROZEN_REQUEST_MS = 3_000;
/** One more look after the end: the last scorer can come late, or extra time can follow. */
const FINAL_LOOK_MS = 4 * 60_000;
/** Timers cannot wait longer than about 24 days. */
const MAX_WAIT_MS = 24 * 60 * 60_000;
/** The server answers, but its source has stopped, so the score only looks current. */
const describeOldScore = (scoreAgeMs?: number): string | null => (scoreAgeMs
  ? `Skor saat ${new Date(Date.now() - scoreAgeMs).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} itibarıyla. Yenisi gelince burada görünür.`
  : null);
const isPageHidden = () => document.visibilityState === 'hidden';

export function useLiveMatchState(
  cachedData: CachedMatchPayload | null,
  currentMatch: MatchData | null,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const [liveMatchState, setLiveMatchState] = useState<LiveMatchState>(
    enabled ? (hasStarted(currentMatch ?? cachedData?.nextMatch) ? 'checking' : 'countdown') : 'idle'
  );
  const [liveMatchData, setLiveMatchData] = useState<LiveMatchData | null>(null);
  const [liveMatchError, setLiveMatchError] = useState<string | null>(null);
  const [countdownEndedFor, setCountdownEndedFor] = useState<string | null>(null);
  // A refreshed object for the same fixture must not restart a finished match.
  const matchKey = currentMatch ? JSON.stringify([
    currentMatch.id, currentMatch.startTimestamp,
    currentMatch.homeTeam.id, currentMatch.awayTeam.id,
    currentMatch.homeTeam.name, currentMatch.awayTeam.name,
  ]) : '';
  const currentMatchRef = useRef(currentMatch);
  useEffect(() => { currentMatchRef.current = currentMatch; }, [currentMatch]);

  useEffect(() => {
    const match = currentMatchRef.current;
    setLiveMatchData(null);
    setLiveMatchError(null);
    if (!enabled || !match) {
      setLiveMatchState('idle');
      return;
    }
    if (!hasStarted(match) && countdownEndedFor !== matchKey) {
      setLiveMatchState('countdown');
      // The countdown on Pano stands still while another tab is open, so the start is watched here.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const watchStart = () => {
        clearTimeout(timer);
        if (hasStarted(match)) setCountdownEndedFor(matchKey);
        else timer = setTimeout(watchStart, Math.min(match.startTimestamp * 1000 - Date.now(), MAX_WAIT_MS));
      };
      watchStart();
      document.addEventListener('visibilitychange', watchStart);
      return () => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', watchStart);
      };
    }

    setLiveMatchState('checking');
    let cancelled = false;
    let stopped = false;
    let hasLiveData = false;
    let lastScoreAt = 0;
    let endedAt = 0;
    let nextPoll: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | null = null;
    let requestedAt = 0;
    let retriedSoon = false;

    const poll = async () => {
      if (cancelled || stopped || request || isPageHidden()) return;
      const controller = new AbortController();
      request = controller;
      requestedAt = Date.now();
      let wait = POLL_MS;
      // Covers both response headers and JSON decoding, not just fetch resolution.
      const timeout = setTimeout(() => controller.abort(), 15_000);
      try {
        const response = await fetch(`${BACKEND_URL}/live-match`, { signal: controller.signal });
        if (!response.ok) throw new Error(`Live match request failed: ${response.status}`);
        const data: LiveMatchData = await response.json();
        if (cancelled || controller.signal.aborted) return;
        retriedSoon = false;

        if (endedAt && !isLiveMatchForScheduledMatch(data, match)) {
          // The server has put the match away; the end stays on the screen.
          stopped = true;
        } else if (data.matchState === 'unsupported') {
          setLiveMatchData(null);
          setLiveMatchState('unsupported');
          setLiveMatchError(null);
          stopped = !isDomesticCup(match);
        } else if (data.matchState === 'no-match' || !isLiveMatchForScheduledMatch(data, match)) {
          hasLiveData = false;
          setLiveMatchData(null);
          setLiveMatchError(null);
          setLiveMatchState(hasStarted(match) ? 'checking' : 'countdown');
          stopped = !hasStarted(match);
        } else {
          hasLiveData = true;
          lastScoreAt = Date.now();
          setLiveMatchData(data);
          setLiveMatchState(data.matchState);
          setLiveMatchError(describeOldScore(data.scoreAgeMs));
          endedAt = data.matchState === 'post' ? endedAt || Date.now() : 0;
          stopped = endedAt > 0 && Date.now() - endedAt >= FINAL_LOOK_MS;
        }
      } catch {
        // The page came back and asked anew.
        if (request !== controller) return;
        const isScoreRecent = hasLiveData && navigator.onLine && Date.now() - lastScoreAt < OLD_SCORE_MS;
        if (!cancelled && !endedAt && !isScoreRecent) {
          if (!retriedSoon) wait = QUICK_RETRY_MS;
          retriedSoon = true;
          setLiveMatchError(hasLiveData
            ? 'Canlı maç verisi yenilenemedi. Son alınan bilgiler gösteriliyor.'
            : 'Canlı maç verisi alınamadı. Yeniden deneniyor.');
        }
      } finally {
        clearTimeout(timeout);
        if (request === controller) {
          request = null;
          if (!cancelled && !stopped && !isPageHidden()) {
            nextPoll = setTimeout(() => { void poll(); }, endedAt ? FINAL_LOOK_MS : wait);
          }
        }
      }
    };

    const handleResume = () => {
      clearTimeout(nextPoll);
      if (isPageHidden()) return;
      retriedSoon = false;
      if (request && Date.now() - requestedAt > FROZEN_REQUEST_MS) {
        const frozen = request;
        request = null;
        frozen.abort();
      }
      void poll();
    };
    void poll();
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleResume);
    window.addEventListener('pageshow', handleResume);
    return () => {
      cancelled = true;
      clearTimeout(nextPoll);
      request?.abort();
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleResume);
      window.removeEventListener('pageshow', handleResume);
    };
  }, [enabled, matchKey, countdownEndedFor]);

  const onCountdownEnd = useCallback(() => {
    if (enabled && matchKey) setCountdownEndedFor(matchKey);
  }, [enabled, matchKey]);

  return { liveMatchState, liveMatchData, liveMatchError, onCountdownEnd };
}
