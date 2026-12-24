/**
 * Pure helper functions extracted from Dashboard.tsx.
 * All functions are side-effect free and unit-testable.
 */

export const isHalftimeDisplay = (statusDetail = '', displayClock = ''): boolean => {
    const status = String(statusDetail || '').trim().toLowerCase();
    const clock = String(displayClock || '').trim().toLowerCase();

    return (
        status === 'ht' ||
        status === 'halftime' ||
        status.includes('half time') ||
        status.includes('devre') ||
        clock === 'ht'
    );
};
