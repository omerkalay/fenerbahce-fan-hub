import { useSyncExternalStore } from 'react';
import { getRetryCount, subscribeSavedData } from '../utils/savedData';

/** Changes each time the connection may be back. */
const useRetryCount = () => useSyncExternalStore(subscribeSavedData, getRetryCount);

export default useRetryCount;
