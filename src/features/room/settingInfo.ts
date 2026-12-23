import type { RoomSettings } from "../../../shared/game/settings";

/** What each setting does, shown by the "i" button beside it. One list for the create page and the room. */
export const SETTING_INFO: Readonly<Record<keyof RoomSettings | "whoCanJoin" | "adultRoom", string>> = {
  whoCanJoin: "Only people with your code or link, or anyone who finds your room in the Random group list.",
  adultRoom: "Allows adult questions and the adult-only deck. Everyone must be 18 or older.",
  deck: "The set of truths and dares the game picks from.",
  difficulties: "How bold the questions can get. Pick one level or several.",
  promptTypes: "Whether the picked player may choose truth, dare or either one.",
  questionSource: "Ready-made uses our decks. Our own uses only the truths and dares you type.",
  selection: "Random lets the spinner pick anyone. In turn goes round the players one by one.",
  avoidRepeat: "Stops the same player being picked twice in a row.",
  spinner: "What spins on screen. It only changes the look.",
  spinLength: "How long the spinner turns before it stops.",
  whoCanSpin: "Who can press Spin: only the host, or also the player who just had a turn.",
  totalTurns: "The game ends and shows results after this many turns.",
  skipsPerGame: "How many times each player can swap a question for another one.",
  passesPerGame: "How many times each player can say no to a turn.",
  respinsPerTurn: "How many times the spinner can be spun again if you don't want that pick.",
  turnTimerSec: "A countdown for each question. When it ends, the host decides what happens.",
  maxPlayers: "The most people who can be in the room.",
  lateJoin: "Whether new people can join after the game has started.",
  showPassCounts: "Whether the results show how many times each player passed.",
  allowPhotos: "Lets players add a photo beside their avatar.",
  chat: "Lets players send messages and emoji to each other.",
  joinApproval: "People asking to join wait until you let them in.",
  playerQuestions: "Another player can swap the card for their own question. Only the first one in a turn counts, and it cannot be changed.",
};
