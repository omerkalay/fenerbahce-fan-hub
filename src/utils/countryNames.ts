/** The site's copy of functions/utils/countryNames.js. Names ESPN spells differently from the locale data, or that are too long for a match row. */
const ESPN_NAMES: Record<string, string> = {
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

const keyOf = (name: string): string => name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\bst\b\.?/g, 'saint')
    .replace(/[^a-z]+/g, ' ')
    .trim();

const buildNames = (): Map<string, string> => {
    const names = new Map<string, string>();
    const english = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
    const turkish = new Intl.DisplayNames(['tr'], { type: 'region', fallback: 'none' });
    const letters = Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index));
    for (const code of letters.flatMap((first) => letters.map((second) => first + second))) {
        const name = english.of(code);
        // Retired codes repeat a current country's name.
        if (name && !names.has(keyOf(name))) names.set(keyOf(name), turkish.of(code) ?? name);
    }
    for (const [name, translated] of Object.entries(ESPN_NAMES)) names.set(keyOf(name), translated);
    return names;
};

let cachedNames: Map<string, string> | null = null;

/** Turkish name of a country's team, its under-21 side included; null for a club. */
export const toTurkishCountry = (name: string): string | null => {
    cachedNames ??= buildNames();
    const [, senior, youth = ''] = name.match(/^(.*?)( U-?\d{2})?$/) ?? [];
    const country = cachedNames.get(keyOf(senior ?? name));
    return country ? country + youth : null;
};
