// @vitest-environment happy-dom
import { render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MatchData } from '../types';
import MatchCountdown from './MatchCountdown';

const NOW = Date.UTC(2026, 11, 27, 12);
const matchIn = (seconds: number) => ({ id: 1, startTimestamp: NOW / 1000 + seconds }) as MatchData;

beforeEach(() => { vi.useFakeTimers({ now: NOW }); });
afterEach(() => { vi.useRealTimers(); });

it('counts down to the kickoff', () => {
    const { container } = render(
        <MatchCountdown matchData={matchIn(9 * 86_400 + 27 * 60 + 37)} liveMatchState="countdown" onCountdownEnd={vi.fn()} />
    );
    expect(container.textContent).toBe('9Gün0Saat27Dk37Sn');
});

it('reports the kickoff once', () => {
    const onCountdownEnd = vi.fn();
    render(<MatchCountdown matchData={matchIn(-1)} liveMatchState="countdown" onCountdownEnd={onCountdownEnd} />);
    vi.advanceTimersByTime(3000);
    expect(onCountdownEnd).toHaveBeenCalledTimes(1);
});
