import { useEffect } from 'react';

let locks = 0;
let previousOverflow = '';

/** Keeps the page still behind a window. The last window to close lets it go, whichever that is. */
const useBodyScrollLock = (locked: boolean): void => {
    useEffect(() => {
        if (!locked) return;
        if (locks === 0) {
            previousOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        }
        locks += 1;
        return () => {
            locks -= 1;
            if (locks === 0) document.body.style.overflow = previousOverflow;
        };
    }, [locked]);
};

export default useBodyScrollLock;
