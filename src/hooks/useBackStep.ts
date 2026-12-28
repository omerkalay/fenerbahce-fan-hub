import { useEffect, useEffectEvent } from 'react';
import { addBackStep } from '../utils/backStack';

/** While `active`, the phone's back button or back swipe calls `onBack` instead of leaving the site. */
export const useBackStep = (active: boolean, onBack: () => void): void => {
    const goBack = useEffectEvent(() => onBack());
    useEffect(() => (active ? addBackStep(() => goBack()) : undefined), [active]);
};
