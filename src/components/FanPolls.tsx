import { useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import { useLinkParam } from '../utils/appLinks';
import { readDeviceCopy, saveDeviceCopy } from '../utils/deviceCopy';
import { FAN_POLL_QUERY_PARAM, listVisibleFanPolls } from '../utils/fanPolls';
import FanPollCard from './FanPollCard';

const COPY_NAME = 'fanPolls';

/** Polls the admin started. Takes no space when there are none. */
const FanPolls = () => {
    const [stored, setStored] = useState<unknown>(() => readDeviceCopy(COPY_NAME));
    const [now, setNow] = useState(() => Date.now());
    const [requestedId, clearRequestedId] = useLinkParam(FAN_POLL_QUERY_PARAM);
    const polls = useMemo(() => listVisibleFanPolls(stored, now), [stored, now]);

    useEffect(() => onValue(ref(database, 'fanPolls/items'), (snapshot) => {
        setNow(Date.now());
        setStored(snapshot.val());
        saveDeviceCopy(COPY_NAME, snapshot.val());
    }, (loadError) => {
        console.error('Fan polls could not be loaded:', loadError);
        setStored(null);
    }), []);

    useEffect(() => {
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    // The card has scrolled to itself by now, so the same link works again later.
    useEffect(() => {
        if (requestedId && polls.some((poll) => poll.id === requestedId)) clearRequestedId();
    }, [clearRequestedId, polls, requestedId]);

    return polls.map((poll) => (
        <FanPollCard key={poll.id} poll={poll} now={now} scrollIntoView={poll.id === requestedId} />
    ));
};

export default FanPolls;
