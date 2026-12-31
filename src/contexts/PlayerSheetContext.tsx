import { useCallback, useState, type ReactNode } from 'react';
import ClubPlayerSheet from '../components/clubs/ClubPlayerSheet';
import ClubSheet from '../components/clubs/ClubSheet';
import ClubSquadSheet from '../components/clubs/ClubSquadSheet';
import OpponentMeetingsSheet from '../components/clubs/OpponentMeetingsSheet';
import PlayerSheet from '../components/player/PlayerSheet';
import { addCard, keyOfCard } from '../utils/clubCardStack';
import { ClubCardsContext, type ClubCard } from './clubCardsContextDef';
import { PlayerSheetContext, type PlayerSheetTarget } from './playerSheetContextDef';

const renderCard = (card: ClubCard, onClose: () => void) => {
    const key = keyOfCard(card);
    if (card.kind === 'team' || card.kind === 'opponent') return <ClubSheet key={key} card={card} onClose={onClose} />;
    if (card.kind === 'meetings') return <OpponentMeetingsSheet key={key} opponent={card.opponent} onClose={onClose} />;
    if (card.kind === 'squad') return <ClubSquadSheet key={key} card={card} onClose={onClose} />;
    return <ClubPlayerSheet key={key} card={card} onClose={onClose} />;
};

/** The pages of our players and the cards of other clubs, which open over any screen. */
export const PlayerSheetProvider = ({ enabled = true, children }: { enabled?: boolean; children: ReactNode }) => {
    const [target, setTarget] = useState<PlayerSheetTarget | null>(null);
    const [cards, setCards] = useState<ClubCard[]>([]);
    const close = useCallback(() => setTarget(null), []);
    const openCard = useCallback((card: ClubCard) => setCards((open) => addCard(open, card)), []);
    const closeCard = useCallback(() => setCards((open) => open.slice(0, -1)), []);

    return (
        <PlayerSheetContext.Provider value={enabled ? setTarget : null}>
            <ClubCardsContext.Provider value={enabled ? openCard : null}>
                {children}
                {cards.map((card) => renderCard(card, closeCard))}
                {target && <PlayerSheet target={target} onClose={close} />}
            </ClubCardsContext.Provider>
        </PlayerSheetContext.Provider>
    );
};
