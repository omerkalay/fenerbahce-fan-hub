import { decodeNameEntities } from './nameEntities';

const PLAYER_NAME_OVERRIDES: Record<string, string> = {
    'munir mercan': 'Levent Mercan',
    'oguz aydin': 'O\u011fuz Ayd\u0131n',
    'ismail yuksek': '\u0130smail Y\u00fcksek',
    'yigit demir': 'Yi\u011fit Efe Demir',
    'irfan can kahveci': '\u0130rfan Can Kahveci',
    'kerem akturkoglu': 'Kerem Akt\u00fcrko\u011flu',
    'matteo guendouzi': 'Matt\u00e9o Guendouzi',
    'milan skriniar': 'Milan \u0160kriniar',
    'nelson semedo': 'N\u00e9lson Semedo',
    'caglar soyyuncu': '\u00c7a\u011flar S\u00f6y\u00fcnc\u00fc',
    'dorgeles nene': 'Dorgeles Nene',
    'nene dorgeles': 'Dorgeles Nene',
    'tarik cetin': 'Tar\u0131k \u00c7etin',
    'cherif': 'Sidiki Cherif',
    // Former players, spelled as fans know them
    'deniz turuc': 'Deniz Türüç',
    'dusan tadic': 'Dušan Tadić',
    'edin dzeko': 'Edin Džeko',
    'ferdi kadioglu': 'Ferdi Kadıoğlu',
    'filip kostic': 'Filip Kostić',
    'sebastian szymanski': 'Sebastian Szymański',
    'dominik livakovic': 'Dominik Livaković',
    'yusuf akcicek': 'Yusuf Akçiçek',
    'altay bayindir': 'Altay Bayındır',
    'mehmet umut nayir': 'Umut Nayır',
    'bartug elmaz': 'Bartuğ Elmaz',
    'cagri balta': 'Çağrı Balta',
    'haydar karatas': 'Haydar Karataş',
    'ugur kaan yildiz': 'Uğur Kaan Yıldız',
    // Süper Lig keepers, listed in İstatistikler
    'arda ozcimen': 'Arda Özçimen',
    'bahadir han gungordu': 'Bahadır Han Güngördü',
    'ertugrul taskiran': 'Ertuğrul Taşkıran',
    'irfan can egribayat': 'İrfan Can Eğribayat',
    'muhammed sengezer': 'Muhammed Şengezer',
    'serhat oztasdelen': 'Serhat Öztaşdelen',
    'ugurcan cakir': 'Uğurcan Çakır'
};

const normalizePlayerKey = (value = ''): string =>
    String(value || '')
        .trim()
        .toLowerCase()
        // ESPN mixes spellings such as "Ismail Yüksek", so accents don't count.
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\u0131/g, 'i')
        .replace(/\s+/g, ' ');

const decodeUnicodeEscapes = (value: string): string =>
    value.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

export const localizePlayerName = (name = ''): string => {
    const raw = decodeNameEntities(String(name || '')).trim();
    if (!raw) return raw;

    const localized = PLAYER_NAME_OVERRIDES[normalizePlayerKey(raw)] || raw;
    return decodeUnicodeEscapes(localized);
};
