import PlayerImage from '../PlayerImage';

const getInitials = (name: string): string => {
    const parts = name.split(' ').filter(Boolean);
    return [parts[0], parts.length > 1 ? parts[parts.length - 1] : '']
        .map((part = '') => part.slice(0, 1))
        .join('')
        .toLocaleUpperCase('tr-TR');
};

/** Round player photo of the statistics rows, with initials when there is none. */
const PlayerAvatar = ({ name, photo }: { name: string; photo?: string | null }) => (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-[13px] font-bold text-slate-300">
        <PlayerImage
            src={photo}
            alt=""
            className="h-full w-full object-cover object-top"
            fallback={<span aria-hidden="true">{getInitials(name)}</span>}
        />
    </span>
);

export default PlayerAvatar;
