import { Illustration } from "./Illustration";

const FRIEND_FILLS = ["fill-primary", "fill-truth", "fill-dare", "fill-truth", "fill-primary", "fill-dare"] as const;
const CENTER = { x: 200, y: 150 };
const RADIUS = { x: 148, y: 98 };

/** Six friends in a circle around a spinning bottle. */
export function HeroBottle({ title = "Friends sitting in a circle around a spinning bottle", className }: { title?: string; className?: string }) {
  return (
    <Illustration viewBox="0 0 400 300" title={title} className={className}>
      <ellipse cx={CENTER.x} cy={CENTER.y + 8} rx="92" ry="62" className="fill-surface stroke-border" strokeWidth="2" />
      <ellipse cx={CENTER.x} cy={CENTER.y + 8} rx="62" ry="40" className="fill-none stroke-border" strokeWidth="2" strokeDasharray="4 7" />
      {FRIEND_FILLS.map((fill, index) => {
        const angle = (index / FRIEND_FILLS.length) * Math.PI * 2 - Math.PI / 2;
        const x = CENTER.x + Math.cos(angle) * RADIUS.x;
        const y = CENTER.y + Math.sin(angle) * RADIUS.y;
        return (
          <g key={index} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <path d="M-22 22a22 18 0 0 1 44 0v4h-44z" className={fill} opacity="0.92" />
            <circle cx="0" cy="-8" r="15" className="fill-surface stroke-text" strokeWidth="2.5" />
            <circle cx="-5" cy="-9" r="1.8" className="fill-text" />
            <circle cx="5" cy="-9" r="1.8" className="fill-text" />
            <path d="M-5 -2.5q5 4 10 0" className="fill-none stroke-text" strokeWidth="2" strokeLinecap="round" />
          </g>
        );
      })}
      <g transform={`translate(${CENTER.x} ${CENTER.y + 8})`}>
        <g className="illo-spin motion-loop">
          <rect x="-4.5" y="-40" width="9" height="22" rx="3" className="fill-surface stroke-text" strokeWidth="2.5" />
          <rect x="-6" y="-44" width="12" height="7" rx="2" className="fill-primary" />
          <rect x="-13" y="-20" width="26" height="52" rx="10" className="fill-truth stroke-text" strokeWidth="2.5" />
          <rect x="-9" y="-6" width="18" height="16" rx="3" className="fill-surface" opacity="0.85" />
        </g>
      </g>
    </Illustration>
  );
}
