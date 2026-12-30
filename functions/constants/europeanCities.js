/** Cities ESPN has named so far, by its spelling. New ones are looked up in Wikidata. */
const CITIES = Object.freeze({
    'Alkmaar': { name: 'Alkmaar', lat: 52.63, lon: 4.75 },
    'Antwerp': { name: 'Anvers', lat: 51.22, lon: 4.4 },
    'Bergen': { name: 'Bergen', lat: 60.39, lon: 5.32 },
    'Birmingham': { name: 'Birmingham', lat: 52.48, lon: -1.9 },
    'Brussels': { name: 'Brüksel', lat: 50.85, lon: 4.35 },
    'Bucuresti': { name: 'Bükreş', lat: 44.43, lon: 26.1 },
    'Chisinau': { name: 'Kişinev', lat: 47.01, lon: 28.86 },
    'Enschede': { name: 'Enschede', lat: 52.22, lon: 6.89 },
    'Farum': { name: 'Farum', lat: 55.81, lon: 12.36 },
    'Frankfurt': { name: 'Frankfurt', lat: 50.11, lon: 8.68 },
    'Glasgow': { name: 'Glasgow', lat: 55.86, lon: -4.25 },
    'Graz': { name: 'Graz', lat: 47.07, lon: 15.44 },
    'Helsinki': { name: 'Helsinki', lat: 60.17, lon: 24.94 },
    'Herning': { name: 'Herning', lat: 56.14, lon: 8.97 },
    'Krakow': { name: 'Krakow', lat: 50.06, lon: 19.94 },
    'Krasnodar': { name: 'Krasnodar', lat: 45.04, lon: 38.98 },
    'Larnaca': { name: 'Larnaka', lat: 34.92, lon: 33.62 },
    'Linz': { name: 'Linz', lat: 48.31, lon: 14.29 },
    'Lisbon': { name: 'Lizbon', lat: 38.72, lon: -9.14 },
    'Lodz': { name: 'Lodz', lat: 51.76, lon: 19.46 },
    'London': { name: 'Londra', lat: 51.51, lon: -0.13 },
    'Lyon': { name: 'Lyon', lat: 45.76, lon: 4.84 },
    'Manchester': { name: 'Manchester', lat: 53.48, lon: -2.24 },
    'Maribor': { name: 'Maribor', lat: 46.55, lon: 15.65 },
    'Milan': { name: 'Milano', lat: 45.46, lon: 9.19 },
    'Milano': { name: 'Milano', lat: 45.46, lon: 9.19 },
    'Monaco': { name: 'Monaco', lat: 43.73, lon: 7.42 },
    'Nottingham': { name: 'Nottingham', lat: 52.95, lon: -1.15 },
    'Odessa': { name: 'Odessa', lat: 46.48, lon: 30.72 },
    'Piraeus': { name: 'Pire', lat: 37.94, lon: 23.65 },
    'Plzen': { name: 'Plzen', lat: 49.75, lon: 13.38 },
    'Prague': { name: 'Prag', lat: 50.08, lon: 14.44 },
    'Razgrad': { name: 'Razgrad', lat: 43.53, lon: 26.52 },
    'Rennes': { name: 'Rennes', lat: 48.12, lon: -1.68 },
    'Rotterdam': { name: 'Rotterdam', lat: 51.92, lon: 4.48 },
    'Saint Petersburg': { name: 'St. Petersburg', lat: 59.94, lon: 30.31 },
    'Sevilla': { name: 'Sevilla', lat: 37.39, lon: -5.98 },
    'Skopje': { name: 'Üsküp', lat: 42, lon: 21.43 },
    'Thun': { name: 'Thun', lat: 46.76, lon: 7.63 },
    'Trnava': { name: 'Trnava', lat: 48.37, lon: 17.59 },
    'Uherske Hradiste': { name: 'Uherske Hradiste', lat: 49.07, lon: 17.46 },
    'Valenciennes': { name: 'Valenciennes', lat: 50.36, lon: 3.52 },
    'Wien': { name: 'Viyana', lat: 48.21, lon: 16.37 },
    'Zagreb': { name: 'Zagreb', lat: 45.81, lon: 15.98 },
    'Zürich': { name: 'Zürih', lat: 47.38, lon: 8.54 },
    'Zabrze': { name: 'Zabrze', lat: 50.32, lon: 18.79 }
});

/** Home cities by ESPN club id, for matches that ESPN lists without a place. */
const CLUB_CITIES = Object.freeze({
    8180: 'Zabrze',
    11336: 'Krasnodar'
});

module.exports = { CITIES, CLUB_CITIES };
