import { PHOTO_MAX_BYTES, PHOTO_SIZE_PX } from "../../../shared/game/constants";
import { PHOTO_MIME } from "../../../shared/game/photo";

/** The biggest centred square that fits inside a picture. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.max(1, Math.min(width, height));
  return { sx: Math.floor((width - side) / 2), sy: Math.floor((height - side) / 2), side };
}

/** JPEG qualities to try, best first, until the thumbnail fits the size limit. */
export const QUALITY_STEPS = [0.8, 0.65, 0.5, 0.35, 0.2] as const;

const toBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, PHOTO_MIME.JPEG, quality));

/**
 * Turns any picture the person picked into a small square JPEG (96 px, a few KB). Done in the browser so the
 * server never receives, stores or sends a full-size photo. Throws a readable Error if the file is not an image.
 */
export async function makeThumbnail(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    // "from-image" applies the phone's rotation, so portrait photos are not sideways.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("That file could not be opened as a picture.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE_PX;
  canvas.height = PHOTO_SIZE_PX;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Your browser cannot prepare photos.");
  const { sx, sy, side } = squareCrop(bitmap.width, bitmap.height);
  context.drawImage(bitmap, sx, sy, side, side, 0, 0, PHOTO_SIZE_PX, PHOTO_SIZE_PX);
  bitmap.close();
  for (const quality of QUALITY_STEPS) {
    const blob = await toBlob(canvas, quality);
    if (blob !== null && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new Error("That picture is too detailed to shrink. Try another one.");
}
