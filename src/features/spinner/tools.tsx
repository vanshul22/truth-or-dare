import { SPINNER, type Spinner } from "../../../shared/game/enums";
import { playerHue } from "../room/viewModel";
import { seatOffset } from "./spinMath";

/**
 * The spinners. They only differ in how they are drawn: the pointer angle (0 = up, clockwise) is the
 * same for all of them, and colours come from CSS variables, so a theme changes the look and never the result.
 * Everything is drawn in a 100 x 100 box with the pointing end at the top.
 */

function Bottle() {
  return (
    <svg viewBox="0 0 100 100" className="spinner-art" aria-hidden="true" focusable="false">
      <path className="sp-cap" d="M45.5 6h9v7h-9z" />
      <path className="sp-body" d="M46.5 13h7l.6 15c.2 4 7.4 8 7.4 17v38c0 4.4-3 7-7.5 7h-7c-4.500 0-7.500-2.600-7.500-7V45c0-9 7.200-13 7.400-17Z" />
      <rect className="sp-label" x="39" y="52" width="22" height="20" rx="2" />
      <path className="sp-shine" d="M43 36c-1.500 3-3 6-3 12v34" />
    </svg>
  );
}

function Pen() {
  return (
    <svg viewBox="0 0 100 100" className="spinner-art" aria-hidden="true" focusable="false">
      <path className="sp-cap" d="M50 7 55 25H45Z" />
      <path className="sp-body" d="M45 25h10v58c0 4-2 7-5 7s-5-3-5-7Z" />
      <rect className="sp-label" x="45" y="62" width="10" height="9" />
      <path className="sp-shine" d="M47.500 30v50" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 100 100" className="spinner-art" aria-hidden="true" focusable="false">
      <path className="sp-body" d="M46 30h8v50h-8Z" />
      <path className="sp-cap" d="M50 5 66 33H34Z" />
      <path className="sp-label" d="M46 68 34 82v13l16-10 16 10V82L54 68Z" />
      <path className="sp-shine" d="M48.5 36v32" />
    </svg>
  );
}

function Rocket() {
  return (
    <svg viewBox="0 0 100 100" className="spinner-art" aria-hidden="true" focusable="false">
      <path className="sp-label" d="M43 73h14l-7 22Z" />
      <path className="sp-cap" d="M40 52 27 76h13Zm20 0 13 24H60Z" />
      <path className="sp-body" d="M39 30h22v43H39Z" />
      <path className="sp-cap" d="M50 4c8 8 11 17 11 26H39c0-9 3-18 11-26Z" />
      <circle className="sp-label" cx="50" cy="45" r="6.5" />
      <path className="sp-shine" d="M43.5 34v34" />
    </svg>
  );
}

function Mic() {
  return (
    <svg viewBox="0 0 100 100" className="spinner-art" aria-hidden="true" focusable="false">
      <path className="sp-body" d="M42 40h16l-4 50q-4 5-8 0Z" />
      <circle className="sp-cap" cx="50" cy="23" r="18" />
      <rect className="sp-label" x="37" y="36" width="26" height="8" rx="3" />
      <path className="sp-shine" d="M40 19q3-8 11-9M46 50l2 34" />
    </svg>
  );
}

function Spoon() {
  return (
    <svg viewBox="0 0 100 100" className="spinner-art" aria-hidden="true" focusable="false">
      <path className="sp-body" d="M46.5 40h7l2.5 47c0 10-12 10-12 0Z" />
      <ellipse className="sp-body" cx="50" cy="25" rx="16" ry="21" />
      <ellipse className="sp-label" cx="50" cy="24" rx="9.5" ry="14" />
      <path className="sp-shine" d="M39 22q1-11 9-15M48.5 50l-1 34" />
    </svg>
  );
}

const WHEEL_RADIUS = 46;

/** One slice of the wheel, centred on `index * 360 / count` so it matches the seat the server picks. */
function slicePath(index: number, count: number): string {
  if (count === 1) return `M50 ${50 - WHEEL_RADIUS}A${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 1 1 49.990 ${50 - WHEEL_RADIUS}Z`;
  const half = 180 / count;
  const toPoint = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return `${(50 + WHEEL_RADIUS * Math.sin(radians)).toFixed(3)} ${(50 - WHEEL_RADIUS * Math.cos(radians)).toFixed(3)}`;
  };
  const centre = (index * 360) / count;
  return `M50 50L${toPoint(centre - half)}A${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 0 1 ${toPoint(centre + half)}Z`;
}

export function Wheel({ names, colors }: { names: readonly string[]; colors: readonly number[] }) {
  const count = names.length;
  return (
    <svg viewBox="0 0 100 100" className="spinner-art spinner-wheel" aria-hidden="true" focusable="false">
      {names.map((name, index) => {
        const { x, y } = seatOffset(index, count);
        const hue = playerHue(colors[index] ?? 0);
        const label = Array.from(name.trim())[0]?.toUpperCase() ?? "?";
        const angle = (index * 360) / count;
        return (
          <g key={index}>
            <path d={slicePath(index, count)} className="sp-slice" style={{ fill: `hsl(${hue} 70% 45% / var(--sp-slice-alpha, 0.85))` }} />
            <text x={50 + x * 33} y={50 + y * 33} className="sp-slice-text" transform={`rotate(${angle} ${50 + x * 33} ${50 + y * 33})`} textAnchor="middle" dominantBaseline="central">
              {label}
            </text>
          </g>
        );
      })}
      <circle cx="50" cy="50" r="7" className="sp-hub" />
    </svg>
  );
}

/** The fixed pointer above a wheel: it does not turn, the wheel does. */
export function WheelPointer() {
  return (
    <svg viewBox="0 0 100 100" className="spinner-pointer" aria-hidden="true" focusable="false">
      <path className="sp-cap" d="M43 1h14L50 12Z" />
    </svg>
  );
}

export const POINTER_TOOLS: Readonly<Record<Exclude<Spinner, typeof SPINNER.WHEEL>, () => React.JSX.Element>> = {
  [SPINNER.BOTTLE]: Bottle,
  [SPINNER.PEN]: Pen,
  [SPINNER.ARROW]: Arrow,
  [SPINNER.ROCKET]: Rocket,
  [SPINNER.MIC]: Mic,
  [SPINNER.SPOON]: Spoon,
};
