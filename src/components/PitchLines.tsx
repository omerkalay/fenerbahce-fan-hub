import { PITCH } from '../utils/shotPitch';

const { width, depth, net } = PITCH;

/** The attacking half with its goal, for maps of shots and goals. */
const PitchLines = () => (
    <g fill="none" stroke="var(--app-text)" strokeOpacity={0.2} strokeWidth={0.25}>
        <path d={`M0.15 ${depth}V0H${width - 0.15}V${depth}`} />
        <path d="M13.84 0V16.5H54.16V0M24.84 0V5.5H43.16V0" />
        <path d="M26.7 16.5A9.15 9.15 0 0 0 41.3 16.5" />
        <path d={`M30.34 0V${-net + 0.6}H37.66V0`} strokeOpacity={0.6} strokeWidth={0.4} />
        <circle cx={34} cy={11} r={0.25} fill="var(--app-text)" fillOpacity={0.3} stroke="none" />
    </g>
);

export default PitchLines;
