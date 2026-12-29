// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ShowMoreButton from '../components/ShowMoreButton';
import { useShowMore } from './useShowMore';

const ROW = 50;
let box: HTMLElement;

const List = () => {
    const showMore = useShowMore();
    return (
        <div data-testid="box" style={{ overflowY: 'auto' }}>
            <ul>{Array.from({ length: showMore.expanded ? 10 : 3 }, (_, index) => <li key={index}>{index}</li>)}</ul>
            <ShowMoreButton {...showMore} />
        </div>
    );
};

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('stays still when the list opens and returns to the same place when it closes', () => {
    // The button stands under the rows, moved up by what the box is scrolled.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => (
        { top: screen.getAllByRole('listitem').length * ROW - box.scrollTop } as DOMRect
    ));
    render(<List />);
    box = screen.getByTestId('box');
    box.scrollTo = (({ top }: ScrollToOptions) => { box.scrollTop = top ?? 0; }) as typeof box.scrollTo;
    box.scrollTop = 40;

    fireEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    expect(box.scrollTop).toBe(40);

    box.scrollTop = 390;
    fireEvent.click(screen.getByRole('button', { name: 'Daha Az' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(box.scrollTop).toBe(40);
});
