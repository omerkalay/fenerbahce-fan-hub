// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SubstitutionList from './SubstitutionList';
import { normalizeLookupKey } from '../../utils/squadPhotoLookup';
import type { LineupPlayer } from '../../types';

describe('SubstitutionList', () => {
    it('shows explicit incoming and outgoing player labels', () => {
        render(
            <SubstitutionList
                substitutions={[{
                    minute: '63',
                    playerIn: 'Youssef En-Nesyri',
                    playerOut: 'Jhon Durán',
                }]}
            />
        );

        expect(screen.getByText('Giren')).toBeInTheDocument();
        expect(screen.getByText('Çıkan')).toBeInTheDocument();
        expect(screen.getByText('Youssef En-Nesyri')).toBeInTheDocument();
        expect(screen.getByText('Jhon Durán')).toBeInTheDocument();
    });

    it('shows saved ratings and goals beside both players', () => {
        render(
            <SubstitutionList
                substitutions={[{ minute: '63', playerIn: 'Youssef En-Nesyri', playerOut: 'Jhon Durán' }]}
                players={[
                    { name: 'Youssef En-Nesyri', jersey: '19', rating: 7.7 } as LineupPlayer,
                    { name: 'Jhon Durán', jersey: '10', rating: 6.4 } as LineupPlayer,
                ]}
                contributions={new Map([[normalizeLookupKey('Youssef En-Nesyri'), { goals: 1, assists: 0 }]])}
            />
        );

        expect(screen.getByLabelText('Puan 7.7')).toBeInTheDocument();
        expect(screen.getByLabelText('Puan 6.4')).toBeInTheDocument();
        expect(screen.getByLabelText('1 gol')).toBeInTheDocument();
    });

    it('shows no rating when none is saved', () => {
        render(<SubstitutionList substitutions={[{ minute: '63', playerIn: 'A Oyuncu', playerOut: 'B Oyuncu' }]} players={[]} />);

        expect(screen.queryByLabelText(/^Puan/)).not.toBeInTheDocument();
    });
});
