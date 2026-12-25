/** Names ESPN spells differently from the locale data, or that are too long for a match row. */
const ESPN_NAMES = {
    'Bosnia-Herzegovina': 'Bosna-Hersek',
    'Cape Verde': 'Yeşil Burun Adaları',
    'Chinese Taipei': 'Çin Taipei',
    'Congo DR': 'Kongo DC',
    England: 'İngiltere',
    'Ivory Coast': 'Fildişi Sahili',
    'Kyrgyz Republic': 'Kırgızistan',
    'Northern Ireland': 'Kuzey İrlanda',
    Palestine: 'Filistin',
    'Republic of Ireland': 'İrlanda',
    Scotland: 'İskoçya',
    'United Arab Emirates': 'BAE',
    'United States': 'ABD',
    Wales: 'Galler'
};

const keyOf = (name) => String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\bst\b\.?/g, 'saint')
    .replace(/[^a-z]+/g, ' ')
    .trim();

const buildNames = () => {
    const names = new Map();
    const english = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
    const turkish = new Intl.DisplayNames(['tr'], { type: 'region', fallback: 'none' });
    const letters = Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index));
    for (const code of letters.flatMap((first) => letters.map((second) => first + second))) {
        const name = english.of(code);
        // Retired codes repeat a current country's name.
        if (name && !names.has(keyOf(name))) names.set(keyOf(name), turkish.of(code));
    }
    for (const [name, translated] of Object.entries(ESPN_NAMES)) names.set(keyOf(name), translated);
    return names;
};

let cachedNames = null;

/** Turkish name of a national team, or ESPN's own name when it is not a known country. */
const toTurkishCountry = (name) => {
    cachedNames ??= buildNames();
    return cachedNames.get(keyOf(name)) || String(name || '');
};

module.exports = { toTurkishCountry };
