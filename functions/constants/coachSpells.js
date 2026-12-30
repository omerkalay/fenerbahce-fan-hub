/**
 * Fenerbahçe's coaches with their first and last day, checked by hand. Later
 * coaches are added from Wikidata (see services/coaches.js).
 */
const COACH_SPELLS = Object.freeze([
    { name: 'Jorge Jesus', start: '2022-07-01', end: '2023-06-30' },
    { name: 'İsmail Kartal', start: '2023-07-03', end: '2024-06-30' },
    { name: 'José Mourinho', start: '2024-07-01', end: '2025-08-29' },
    { name: 'Domenico Tedesco', start: '2025-09-09', end: '2026-04-27' },
    { name: 'Zeki Murat Göle', start: '2026-04-28', end: '2026-05-31', isInterim: true },
    { name: 'İsmail Kartal', start: '2026-06-18', end: '2026-10-28' },
    { name: 'Dirk Kuyt', start: '2026-10-29', end: '2026-11-05', isInterim: true },
    { name: 'Emre Belözoğlu', start: '2026-11-06', end: null }
]);

module.exports = { COACH_SPELLS };
