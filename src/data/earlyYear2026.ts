/**
 * League and European matches from January to May 2026: their player rows were
 * never stored, later ones are. Goals and starts by player.
 */
export const EARLY_2026 = {
    matchIds: [
        '750077', '757908', '750088', '757933', '750093', '750106', '750112', '401858776', '750118', '401858780', '750125',
        '750138', '750144', '750156', '750163', '750177', '750181', '750191', '750200', '750214', '750218'
    ],
    players: {
        'Anthony Musaba': [1, 10],
        'Archie Brown': [1, 8],
        'Ederson': [0, 16],
        'Edson Álvarez': [0, 1],
        'Fred': [3, 6],
        'Ismail Yüksek': [1, 11],
        'Jayden Oosterwolde': [0, 18],
        'Jhon Durán': [0, 1],
        'Kerem Aktürkoglu': [9, 16],
        'Marco Asensio': [3, 12],
        'Matteo Guendouzi': [1, 17],
        'Mert Günok': [0, 4],
        'Mert Müldür': [0, 11],
        'Milan Skriniar': [0, 10],
        'Munir Mercan': [0, 7],
        "N'Golo Kanté": [2, 15],
        'Nene Dorgeles': [7, 11],
        'Nélson Semedo': [0, 16],
        'Oguz Aydin': [0, 2],
        'Sidiki Cherif': [2, 9],
        'Talisca': [10, 14],
        'Tarik Cetin': [0, 1],
        'Yiğit Demir': [0, 6],
        'Youssef En-Nesyri': [0, 2],
        'Çaglar Söyüncü': [0, 7]
    } as Record<string, [goals: number, starts: number]>
};
