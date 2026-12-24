import { useEffect, useRef, useState } from 'react';
import { useSwipeDownToClose } from '../hooks/useSwipeDownToClose';
import { findEmoji, PICKER_EMOJIS } from '../utils/shareReactions';

interface ShareEmojiPickerProps {
    onPick: (emoji: string) => void;
    onClose: () => void;
}

/** Sheet behind the "+" of a share: ready emojis, or any other from the phone's keyboard. */
const ShareEmojiPicker = ({ onPick, onClose }: ShareEmojiPickerProps) => {
    const sheetRef = useRef<HTMLDivElement>(null);
    const [text, setText] = useState('');

    useSwipeDownToClose(sheetRef, onClose, false);

    useEffect(() => {
        sheetRef.current?.focus();
    }, []);

    const handleText = (value: string) => {
        const emoji = findEmoji(value);
        if (emoji) onPick(emoji);
        else setText(value);
    };

    return (
        <div className="share-picker" onClick={onClose}>
            <div
                ref={sheetRef}
                className="share-picker-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Emoji seç"
                tabIndex={-1}
                onClick={(event) => event.stopPropagation()}
            >
                <span className="share-picker-grip" aria-hidden="true" />
                <div className="share-picker-grid">
                    {PICKER_EMOJIS.map((emoji) => (
                        <button key={emoji} type="button" onClick={() => onPick(emoji)}>{emoji}</button>
                    ))}
                </div>
                <input
                    type="text"
                    value={text}
                    onChange={(event) => handleText(event.target.value)}
                    placeholder="Klavyeden başka emoji yaz"
                    aria-label="Klavyeden başka emoji yaz"
                    autoComplete="off"
                />
                {text.trim() && <p role="status">Klavyenin emoji kısmından bir emoji seç.</p>}
            </div>
        </div>
    );
};

export default ShareEmojiPicker;
