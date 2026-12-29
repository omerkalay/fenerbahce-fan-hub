import type { AdminFanNotification } from '../services/admin';

export const NOTIFICATION_LABELS: Record<AdminFanNotification, string> = {
    generalNotifications: 'Önemli duyurular',
    threeHours: 'Maça 3 saat kala',
    oneHour: 'Maça 1 saat kala',
    thirtyMinutes: 'Maça 30 dk kala',
    fifteenMinutes: 'Maça 15 dk kala',
    dailyCheck: 'Sabah maç kontrolü',
    predictionReminder: 'Tahmin hatırlatması',
    liveGoals: 'Goller',
    liveMatchEvents: 'Maç başı ve sonu',
    redCards: 'Kırmızı kart',
    predictionResult: 'Tahmin sonucu',
    squadNews: 'Ceza ve sakatlık',
    transfers: 'Transferler',
    rivalDrops: 'Rakip puan kaybı',
    shares: 'Paylaşımlar',
    nationalGoals: 'Milli maçta golümüz'
};
