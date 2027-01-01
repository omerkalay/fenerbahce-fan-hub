import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import type { TransferCountries } from '../types';
import { readDeviceCopy, saveDeviceCopy } from '../utils/deviceCopy';

const COPY_NAME = 'transferWindows';

/** When the transfer windows open and close, by country. Null until they are known. */
export const useTransferWindows = (): TransferCountries | null => {
    const [countries, setCountries] = useState<TransferCountries | null>(() => readDeviceCopy<TransferCountries>(COPY_NAME));

    useEffect(() => onValue(ref(database, 'cache/transferWindows/countries'), (snapshot) => {
        const value = snapshot.val() as TransferCountries | null;
        setCountries(value);
        saveDeviceCopy(COPY_NAME, value);
    }, () => undefined), []);

    return countries;
};
