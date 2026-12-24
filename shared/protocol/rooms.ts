import { z } from "zod";
import { ROOM_MODE, type RoomMode, type RoomStatus } from "../game/enums";
import { isValidRoomCode } from "../game/room-code";
import { settingsPatchSchema } from "../game/settings";
import { deviceIdSchema } from "./messages";

/** POST /v1/rooms: create a room; the creator becomes its host. */
export const createRoomRequestSchema = z.strictObject({
  mode: z.enum(ROOM_MODE),
  /** Fixed for the life of the room. */
  isAdult: z.boolean(),
  nickname: z.string().max(100),
  deviceId: deviceIdSchema,
  /** The host confirms they are an adult (required when `isAdult`). */
  ageAttested: z.boolean(),
  /** An open room: listed for strangers. Remote rooms only, never 18+, and the host must confirm they are an adult. Fixed for the life of the room. */
  isPublic: z.boolean().optional(),
  /** Start with a computer player already seated (not for shared-screen or open rooms). */
  bot: z.boolean().optional(),
  settings: settingsPatchSchema.optional(),
});
export type CreateRoomRequest = z.infer<typeof createRoomRequestSchema>;

export type CreateRoomResponse = {
  code: string;
  playerId: string;
  /** Shown once. The browser keeps it to resume; the server keeps only its hash. */
  token: string;
  epoch: string;
};

/** GET /v1/rooms/:code: what a visitor sees before joining. No nicknames. */
export type RoomInfoResponse = {
  code: string;
  mode: RoomMode;
  isAdult: boolean;
  /** An open room (listed for strangers). */
  isPublic: boolean;
  /** Everyone who joins must confirm they are 18 or older (18+ rooms and open rooms). */
  adultsOnly: boolean;
  /** The host lets people in one by one. */
  needsApproval: boolean;
  status: RoomStatus;
  playerCount: number;
  maxPlayers: number;
  /** False when the room is full or closed to late joiners. */
  joinable: boolean;
};

export const roomCodeParamSchema = z.string().refine(isValidRoomCode, "Not a valid room code");
