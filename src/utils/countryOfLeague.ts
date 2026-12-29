const COUNTRIES: Record<string, string> = {
    arg: 'Arjantin', aus: 'Avustralya', aut: 'Avusturya', bel: 'Belçika', bra: 'Brezilya', chi: 'Şili', chn: 'Çin', col: 'Kolombiya',
    cyp: 'Kıbrıs', cze: 'Çekya', den: 'Danimarka', ecu: 'Ekvador', eng: 'İngiltere', esp: 'İspanya', fra: 'Fransa', ger: 'Almanya',
    gre: 'Yunanistan', hun: 'Macaristan', ita: 'İtalya', jpn: 'Japonya', kor: 'Güney Kore', ksa: 'Suudi Arabistan', mex: 'Meksika',
    ned: 'Hollanda', nor: 'Norveç', per: 'Peru', pol: 'Polonya', por: 'Portekiz', qat: 'Katar', rou: 'Romanya', rus: 'Rusya',
    sco: 'İskoçya', sui: 'İsviçre', swe: 'İsveç', tur: 'Türkiye', uae: 'BAE', usa: 'ABD'
};

/** "İspanya" for ESPN's esp.1. */
export const countryOfLeague = (leagueSlug: string): string | undefined => COUNTRIES[leagueSlug.split('.')[0]];
