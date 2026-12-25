// @vitest-environment happy-dom
import { useLayoutEffect, useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TeamLogo from './TeamLogo';

vi.mock('../services/api', () => ({ BACKEND_URL: 'https://example.com/api' }));

const shimmer = (container: HTMLElement) => container.querySelector('.animate-shimmer');
const crest = () => screen.getByAltText('Trabzonspor logosu');

/** Loads the crest right after it is on the page, before effects run, as a cached picture can. */
const CachedCrest = () => {
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        ref.current?.querySelector('img')?.dispatchEvent(new Event('load'));
    }, []);
    return <div ref={ref}><TeamLogo teamId={3051} name="Trabzonspor" /></div>;
};

describe('TeamLogo', () => {
    it('shows the loading shimmer only until the crest has loaded', () => {
        const { container } = render(<TeamLogo teamId={3051} name="Trabzonspor" />);
        expect(shimmer(container)).not.toBeNull();
        fireEvent.load(crest());
        expect(shimmer(container)).toBeNull();
    });

    it('stops the shimmer for a cached crest that loads before effects run', () => {
        const { container } = render(<CachedCrest />);
        expect(shimmer(container)).toBeNull();
    });

    it('stays loaded when fresh match data points to the same crest', () => {
        const { container, rerender } = render(<TeamLogo teamId={3051} name="Trabzonspor" />);
        fireEvent.load(crest());
        rerender(<TeamLogo teamId={3051} name="Trabzonspor" logoUrl="" />);
        expect(shimmer(container)).toBeNull();
    });

    it('loads again when the team changes, and shows initials when a crest fails', () => {
        const { container, rerender } = render(<TeamLogo teamId={3051} name="Trabzonspor" />);
        fireEvent.load(crest());
        rerender(<TeamLogo teamId={3052} name="Trabzonspor" />);
        expect(shimmer(container)).not.toBeNull();
        fireEvent.error(crest());
        expect(screen.getByText('T')).toBeInTheDocument();
        expect(shimmer(container)).toBeNull();
    });

    it('shows initials without a shimmer when there is no crest at all', () => {
        const { container } = render(<TeamLogo teamId={null} name="Trabzonspor" />);
        expect(screen.getByText('T')).toBeInTheDocument();
        expect(shimmer(container)).toBeNull();
    });
});
