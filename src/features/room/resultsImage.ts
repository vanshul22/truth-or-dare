import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { joinNames, medalFor, placesOf, rankPlayers, winnersOf } from "./resultsView";

const WIDTH = 1080;
const HEIGHT = 1350;
const MAX_ROWS = 8;

type Palette = { bg: string; surface: string; text: string; muted: string; primary: string; truth: string; dare: string };

/** The colours of the theme the person is using, so the card they share matches what they see. */
function paletteOf(): Palette {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    bg: read("--bg", "#0b0b14"),
    surface: read("--surface", "#16162b"),
    text: read("--text", "#f4f4ff"),
    muted: read("--muted", "#a9a9c8"),
    primary: read("--primary", "#a855f7"),
    truth: read("--truth", "#22d3ee"),
    dare: read("--dare", "#f43f5e"),
  };
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let shortened = text;
  while (shortened.length > 1 && ctx.measureText(`${shortened}…`).width > maxWidth) shortened = shortened.slice(0, -1);
  return `${shortened}…`;
}

/** Spray-paint look: the same word drawn several times in different colours, shifted, then once on top. */
function graffiti(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, palette: Palette): void {
  ctx.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  const layers: [string, number][] = [[palette.dare, 12], [palette.truth, 7]];
  for (const [colour, offset] of layers) {
    ctx.fillStyle = colour;
    ctx.fillText(text, x + offset, y + offset);
  }
  ctx.lineWidth = 10;
  ctx.strokeStyle = palette.bg;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = palette.text;
  ctx.fillText(text, x, y);
}

/** Draws the results card as a PNG. Returns null where a canvas cannot be made. */
export async function makeResultsImage(room: RoomSnapshot): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (ctx === null) return null;
  const palette = paletteOf();

  const sky = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  sky.addColorStop(0, palette.bg);
  sky.addColorStop(1, palette.primary);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // Paint splatters.
  ctx.globalAlpha = 0.22;
  const splats: [number, number, number, string][] = [[120, 160, 90, palette.truth], [930, 230, 70, palette.dare], [880, 1180, 110, palette.truth], [170, 1130, 80, palette.dare], [540, 70, 40, palette.primary]];
  for (const [x, y, r, colour] of splats) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(WIDTH / 2, 190);
  ctx.rotate((-4 * Math.PI) / 180);
  graffiti(ctx, "TRUTH OR DARE", 0, 0, 104, palette);
  ctx.restore();

  const ranked = rankPlayers(room.players);
  const places = placesOf(ranked);
  const winners = winnersOf(room.players);

  // The winner.
  ctx.textAlign = "center";
  ctx.font = "150px sans-serif";
  ctx.fillText(winners.length > 0 ? "🏆" : "🎉", WIDTH / 2, 400);
  ctx.fillStyle = palette.text;
  ctx.font = '800 76px "Segoe UI", Arial, sans-serif';
  const headline = winners.length === 0 ? "Nobody won this time" : joinNames(winners.map((player) => player.nickname));
  ctx.fillText(fitText(ctx, headline, WIDTH - 160), WIDTH / 2, 500);
  ctx.font = '600 42px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = palette.truth;
  ctx.fillText(winners.length === 0 ? "Better luck next round" : winners.length === 1 ? "is the winner" : "share the win", WIDTH / 2, 560);

  // The ranking.
  const top = 620;
  const rowHeight = rowHeightFor(ranked.length);
  ranked.slice(0, MAX_ROWS).forEach((player, index) => {
    const y = top + index * rowHeight;
    ctx.fillStyle = palette.surface;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.roundRect(110, y, WIDTH - 220, rowHeight - 14, 26);
    ctx.fill();
    ctx.globalAlpha = 1;
    const place = places[index] as number;
    ctx.textAlign = "left";
    ctx.fillStyle = palette.text;
    ctx.font = '700 44px "Segoe UI", Arial, sans-serif';
    ctx.fillText(medalFor(place) ?? `${place}`, 140, y + rowHeight / 2 + 8);
    ctx.fillText(fitText(ctx, player.nickname, 520), 240, y + rowHeight / 2 + 8);
    ctx.textAlign = "right";
    ctx.fillStyle = palette.truth;
    ctx.fillText(`${player.stats.done} done`, WIDTH - 140, y + rowHeight / 2 + 8);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = palette.text;
  ctx.font = '600 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${room.progress.played} turns played`, WIDTH / 2, HEIGHT - 110);
  ctx.fillStyle = palette.muted;
  ctx.font = '500 30px "Segoe UI", Arial, sans-serif';
  ctx.fillText(window.location.host, WIDTH / 2, HEIGHT - 60);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

/** Rows get shorter when there are many players, so the card always fits. */
function rowHeightFor(count: number): number {
  return Math.min(104, Math.floor(620 / Math.max(1, Math.min(count, MAX_ROWS))));
}
