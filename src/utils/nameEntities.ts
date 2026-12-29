/**
 * ESPN sends a few Turkish letters as codes and capitalises the letter after
 * them: "&#304;Smail" and "Bahad&#305;R" are İsmail and Bahadır.
 */
export const decodeNameEntities = (name: string): string => (
    name.replace(/&#(\d+);(\p{Lu}?)/gu, (_, code: string, next: string) => String.fromCodePoint(Number(code)) + next.toLowerCase())
);
