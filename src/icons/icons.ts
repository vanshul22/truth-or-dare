import {
  Check,
  Copy,
  Crown,
  Flame,
  Hand,
  Heart,
  HeartHandshake,
  MessageCircleQuestionMark,
  Monitor,
  Moon,
  Palette,
  PartyPopper,
  PenLine,
  RotateCw,
  Settings,
  Share2,
  SkipForward,
  Smile,
  Sparkles,
  Sun,
  Type,
  UserX,
  Users,
  Vibrate,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { DECK_ID, SPINNER, type DeckId, type Spinner } from "../../shared/game/enums";
import { BottleIcon, WheelIcon } from "./custom";

export type AppIcon = LucideIcon;

/** One name per job. Screens use `ICON.TRUTH`, never a Lucide import, so a swap happens in one place. */
export const ICON = {
  TRUTH: MessageCircleQuestionMark,
  DARE: Zap,
  DONE: Check,
  PASS: Hand,
  SKIP: SkipForward,
  RESPIN: RotateCw,
  HOST: Crown,
  KICK: UserX,
  AWAY: WifiOff,
  SHARE: Share2,
  COPY: Copy,
  SETTINGS: Settings,
  THEME: Palette,
  MOTION: Sparkles,
  SOUND_ON: Volume2,
  SOUND_OFF: VolumeX,
  HAPTICS: Vibrate,
  TEXT_SIZE: Type,
  LIGHT: Sun,
  DARK: Moon,
  SYSTEM: Monitor,
} as const;

export const DECK_ICON: Readonly<Record<DeckId, AppIcon>> = {
  [DECK_ID.FRIENDS_NORMAL]: Smile,
  [DECK_ID.FRIENDS_BOLD]: Flame,
  [DECK_ID.COUPLES_LOVE]: Heart,
  [DECK_ID.COUPLES_BOLD]: HeartHandshake,
  [DECK_ID.OPPOSITE_GENDER_FRIENDS]: Users,
  [DECK_ID.GROUP_NORMAL]: PartyPopper,
  [DECK_ID.GROUP_BOLD]: Flame,
};

export const SPINNER_ICON: Readonly<Record<Spinner, AppIcon>> = {
  [SPINNER.BOTTLE]: BottleIcon,
  [SPINNER.PEN]: PenLine,
  [SPINNER.WHEEL]: WheelIcon,
};

/** Standard sizes in pixels. */
export const ICON_SIZE = { SM: 16, MD: 20, LG: 24, XL: 32 } as const;
