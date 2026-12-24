// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import LiveScore from './LiveScore';

it.each([['2-1', 'önde', 'text-emerald-400'], ['0-1', 'geride', 'text-rose-400'], ['1-1', 'berabere', 'text-slate-300']])(
    'colours %s by how the team is doing', (score, label, color) => {
        render(<LiveScore score={score} />);
        const element = screen.getByText(score);
        expect(element).toHaveClass(color);
        expect(element).toHaveTextContent(`canlı, ${label}`);
    }
);
