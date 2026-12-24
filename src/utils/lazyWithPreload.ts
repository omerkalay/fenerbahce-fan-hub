import { lazy, type ComponentType } from 'react';

/** A component in its own file, which can also be fetched before it is needed. */
export const lazyWithPreload = <Props extends object>(load: () => Promise<{ default: ComponentType<Props> }>) => (
    Object.assign(lazy(load), { preload: () => { void load().catch(() => undefined); } })
);
