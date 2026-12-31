import {
  FENERBAHCE_ANNIVERSARY_CREST_URL,
  FENERBAHCE_CREST_URL,
  isFenerbahceTeamName,
  resolveTeamCrest,
} from './teamCrest';

describe('team crests', () => {
  it.each(['Fenerbahçe', 'Fenerbahce', 'FENERBAHÇE SK'])(
    'recognizes %s as Fenerbahçe',
    (name) => {
      expect(isFenerbahceTeamName(name)).toBe(true);
    },
  );

  it('shows the 120th year crest until the season ends, then the normal one', () => {
    const crest = () => resolveTeamCrest({
      defaultSrc: 'https://example.com/classic.png',
      teamName: 'Fenerbahçe',
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-06-30T12:00:00Z'));
    expect(crest()).toBe(FENERBAHCE_ANNIVERSARY_CREST_URL);
    vi.setSystemTime(new Date('2027-07-01T12:00:00Z'));
    expect(crest()).toBe(FENERBAHCE_CREST_URL);
    vi.useRealTimers();
  });

  it('does not replace an opponent crest', () => {
    expect(resolveTeamCrest({
      defaultSrc: 'https://example.com/opponent.png',
      teamName: 'Beşiktaş',
    })).toBe('https://example.com/opponent.png');
  });

  it('can replace an explicitly identified Fenerbahçe crest without a name or source', () => {
    expect(resolveTeamCrest({ isFenerbahce: true }))
      .toBe(resolveTeamCrest({ teamName: 'Fenerbahçe' }));
  });
});
