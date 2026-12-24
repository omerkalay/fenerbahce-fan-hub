import { expect, it } from 'vitest';
import { shrinkEspnLogo } from './espnLogo';

it('asks ESPN for a small crest and leaves other pictures alone', () => {
    const small = 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/436.png&w=128&h=128';
    expect(shrinkEspnLogo('https://a.espncdn.com/i/teamlogos/soccer/500/436.png')).toBe(small);
    expect(shrinkEspnLogo(small)).toBe(small);
    expect(shrinkEspnLogo('https://media.api-sports.io/football/teams/611.png')).toBe('https://media.api-sports.io/football/teams/611.png');
});
