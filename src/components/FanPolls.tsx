import { useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../firebase';
import { FAN_POLL_QUERY_PARAM, listVisibleFanPolls } from '../utils/fanPolls';
import FanPollCard from './FanPollCard';

/** Takes the poll id a push notification carries, then cleans the address bar. */
const takeRequestedPollId = (): string | null => {
    const url = new URL(window.location.href);
    const pollId = url.searchParams.get(FAN_POLL_QUERY_PARAM);
    if (pollId) {
        url.searchParams.delete(FAN_POLL_QUERY_PARAM);
        window.history.replaceState(window.history.state, '', url);
    }
    return pollId;
};

/** Polls the admin started. Takes no space when there are none. */
const FanPolls = () => {
    const [stored, setStored] = useState<unknown>(null);
    const [now, setNow] = useState(() => Date.now());
    const [requestedId, setRequestedId] = useState<string | null>(null);
    const polls = useMemo(() => listVisibleFanPolls(stored, now), [stored, now]);

    useEffect(() => {
        const pollId = takeRequestedPollId();
        if (pollId) setRequestedId(pollId);
    }, []);

    useEffect(() => onValue(ref(database, 'fanPolls/items'), (snapshot) => {
        setNow(Date.now());
        setStored(snapshot.val());
    }, (loadError) => {
        console.error('Fan polls could not be loaded:', loadError);
        setStored(null);
    }), []);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    return polls.map((poll) => (
        <FanPollCard key={poll.id} poll={poll} now={now} scrollIntoView={poll.id === requestedId} />
    ));
};

export default FanPolls;
