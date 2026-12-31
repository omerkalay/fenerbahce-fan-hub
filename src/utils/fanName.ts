/** "Taraftar 4821" for an account without a name; the same number as functions/utils/fanName.js gives. */
export const toNumberedName = (uid: string): string => {
    let hash = 0x811c9dc5;
    for (const letter of uid) hash = Math.imul(hash ^ (letter.codePointAt(0) ?? 0), 0x01000193) >>> 0;
    return `Taraftar ${1000 + (hash % 9000)}`;
};
