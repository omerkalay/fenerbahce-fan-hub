// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ModalViewport from './ModalViewport';

afterEach(() => vi.unstubAllGlobals());

describe('ModalViewport', () => {
    it('escapes clipped ancestors and keeps close controls working', () => {
        const close = vi.fn();
        const { container, unmount } = render(
            <div style={{ overflow: 'hidden', transform: 'translateY(-200px)' }}>
                <ModalViewport role="dialog" aria-label="Test paneli">
                    <div><button onClick={close} aria-label="Kapat">×</button></div>
                </ModalViewport>
            </div>,
        );
        const dialog = screen.getByRole('dialog');
        expect(dialog.parentElement).toBe(document.body);
        expect(container.contains(dialog)).toBe(false);
        fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));
        expect(close).toHaveBeenCalledOnce();
        unmount();
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('follows the visible viewport when the keyboard opens and removes listeners', () => {
        const viewport = Object.assign(new EventTarget(), { height: 852, offsetTop: 0 });
        const remove = vi.spyOn(viewport, 'removeEventListener');
        vi.stubGlobal('visualViewport', viewport);
        const { unmount } = render(<ModalViewport role="dialog"><div>İçerik</div></ModalViewport>);
        const backdrop = screen.getByRole('dialog');
        const dialog = backdrop.firstElementChild as HTMLElement;
        expect(backdrop.style.getPropertyValue('--modal-height')).toBe('');
        expect(dialog.style.getPropertyValue('--modal-height')).toBe('852px');
        act(() => {
            viewport.height = 420;
            viewport.offsetTop = 30;
            viewport.dispatchEvent(new Event('resize'));
        });
        expect(dialog.style.getPropertyValue('--modal-height')).toBe('420px');
        expect(dialog.style.getPropertyValue('--modal-top')).toBe('30px');
        expect(backdrop.style.getPropertyValue('--modal-top')).toBe('');
        unmount();
        expect(remove).toHaveBeenCalledWith('resize', expect.any(Function));
        expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
    });

    it('closes when it is pulled down, not after a short pull, in a scrolled list or in a form', () => {
        vi.useFakeTimers();
        const close = vi.fn();
        const pull = (target: HTMLElement, distance: number) => {
            const at = (y: number) => [{ clientX: 100, clientY: y }];
            fireEvent.touchStart(target, { touches: at(100) });
            act(() => { vi.advanceTimersByTime(200); });
            fireEvent.touchMove(target, { touches: at(100 + distance), cancelable: true });
            fireEvent.touchEnd(target, { touches: [], changedTouches: at(100 + distance) });
            act(() => { vi.advanceTimersByTime(400); });
        };
        const view = (pullToClose: boolean) => (
            <ModalViewport role="dialog" onClose={close} pullToClose={pullToClose}><div><div><p>Liste</p></div></div></ModalViewport>
        );
        const { rerender } = render(view(true));
        const row = screen.getByText('Liste');
        pull(row, 60);
        row.parentElement!.scrollTop = 40;
        pull(row, 200);
        row.parentElement!.scrollTop = 0;
        rerender(view(false));
        pull(row, 200);
        expect(close).not.toHaveBeenCalled();

        rerender(view(true));
        pull(row, 200);
        expect(close).toHaveBeenCalledOnce();
        vi.useRealTimers();
    });

    describe('stray moves', () => {
        const close = vi.fn();
        const at = (y: number) => [{ clientX: 100, clientY: y }];
        /** Finger positions, 16 ms apart. */
        const drag = (target: HTMLElement, path: number[]) => {
            fireEvent.touchStart(target, { touches: at(path[0]) });
            path.slice(1).forEach((y) => {
                act(() => { vi.advanceTimersByTime(16); });
                fireEvent.touchMove(target, { touches: at(y), cancelable: true });
            });
            fireEvent.touchEnd(target, { touches: [], changedTouches: at(path[path.length - 1]) });
            act(() => { vi.advanceTimersByTime(400); });
        };
        const open = () => {
            render(
                <ModalViewport role="dialog" onClose={close} onClick={close}>
                    <div onClick={(event) => event.stopPropagation()}>
                        <h2>Başlık</h2>
                        <div style={{ overflowY: 'auto' }}><p>Satır</p></div>
                    </div>
                </ModalViewport>,
            );
            const list = screen.getByText('Satır').parentElement!;
            Object.defineProperties(list, { scrollHeight: { value: 900 }, clientHeight: { value: 300 } });
            return list;
        };

        beforeEach(() => { vi.useFakeTimers(); close.mockClear(); });
        afterEach(() => vi.useRealTimers());

        it('closes on a flick of the header but not of the list', () => {
            open();
            drag(screen.getByText('Satır'), [100, 130, 160, 190]);
            expect(close).not.toHaveBeenCalled();
            drag(screen.getByText('Başlık'), [100, 130, 160, 190]);
            expect(close).toHaveBeenCalledOnce();
        });

        it('leaves the window open right after its list has scrolled back to the top', () => {
            const list = open();
            fireEvent.scroll(list);
            drag(screen.getByText('Satır'), [100, 200, 300, 400]);
            expect(close).not.toHaveBeenCalled();
            act(() => { vi.advanceTimersByTime(500); });
            drag(screen.getByText('Satır'), [100, 200, 300, 400]);
            expect(close).toHaveBeenCalledOnce();
        });

        it('still closes when the window turns into a form while it slides away', () => {
            const view = (pullToClose: boolean) => (
                <ModalViewport role="dialog" onClose={close} pullToClose={pullToClose}><div><h2>Başlık</h2></div></ModalViewport>
            );
            const { rerender } = render(view(true));
            const title = screen.getByText('Başlık');
            fireEvent.touchStart(title, { touches: at(100) });
            fireEvent.touchMove(title, { touches: at(400), cancelable: true });
            fireEvent.touchEnd(title, { touches: [], changedTouches: at(400) });
            rerender(view(false));
            act(() => { vi.advanceTimersByTime(400); });
            expect(close).toHaveBeenCalledOnce();
        });

        it('stays open when the finger goes back up', () => {
            open();
            drag(screen.getByText('Başlık'), [100, 250, 400, 380, 340, 300]);
            expect(close).not.toHaveBeenCalled();
        });

        it('ignores a tap outside while it opens or right at its edge', () => {
            open();
            const backdrop = screen.getByRole('dialog');
            vi.spyOn(screen.getByText('Başlık').parentElement!, 'getBoundingClientRect')
                .mockReturnValue(new DOMRect(0, 300, 390, 500));
            fireEvent.click(backdrop, { detail: 1, clientX: 100, clientY: 100 });
            act(() => { vi.advanceTimersByTime(500); });
            fireEvent.click(backdrop, { detail: 1, clientX: 100, clientY: 285 });
            expect(close).not.toHaveBeenCalled();
            fireEvent.click(backdrop, { detail: 1, clientX: 100, clientY: 100 });
            expect(close).toHaveBeenCalledOnce();
        });
    });
});
