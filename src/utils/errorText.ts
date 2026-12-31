/** The server's own Turkish message, or the fallback; browsers describe a lost connection in English. */
export const errorText = (error: unknown, fallback: string): string => {
    if (error instanceof TypeError) return 'Bağlantı yok gibi. İnternetini kontrol et ve tekrar dene.';
    return error instanceof Error && error.message ? error.message : fallback;
};
