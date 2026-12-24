import type { ReactionEmoji } from "@shared/game/chat";

/*
 * What the bot says. Display data: edit freely. Keep it everyday English and Hinglish, playful and never
 * cruel or sexual (the same lines are used in every deck). The bot always admits to being a bot when asked.
 */
export const MOOD = {
  GREET: "greet",
  YOUR_TURN: "yourTurn",
  TRUTH: "truth",
  DARE: "dare",
  PRAISE: "praise",
  TEASE_PASS: "teasePass",
  TEASE_SKIP: "teaseSkip",
  MY_TURN: "myTurn",
  MY_DONE: "myDone",
  ASKED: "asked",
  GAME_OVER: "gameOver",
  HELLO: "hello",
  LAUGH: "laugh",
  QUESTION: "question",
  IDENTITY: "identity",
  CHATTER: "chatter",
} as const;
export type Mood = (typeof MOOD)[keyof typeof MOOD];

/** `{name}` is replaced with the person's nickname. */
export const LINES: Readonly<Record<Mood, readonly string[]>> = {
  [MOOD.GREET]: ["Hiii! Ready? Aaj sach bolna padega 😏", "Chalo shuru karte hain! No cheating, {name} 👀", "Finally, game time! I am warmed up 🔥", "Hello hello! Dar toh nahi lag raha, {name}? 😄"],
  [MOOD.YOUR_TURN]: ["Ooo {name}, your turn now 👀", "The spin has spoken. {name}!", "Arre wah, {name} fas gaye 😂", "{name}, deep breath le lo 😏"],
  [MOOD.TRUTH]: ["Truth? Okay, only the real one 😌", "Sach bolna, I will know 🤨", "Ooh this one is good. Spill it!", "No filmy answer please, {name} 😂"],
  [MOOD.DARE]: ["Dare! Himmat hai 🔥", "Brave choice, {name}. I am watching 👀", "Now this I want to see 😂", "Popcorn ready hai 🍿"],
  [MOOD.PRAISE]: ["Arre wah, {name}! Full marks 👏", "That was solid, I am impressed 😎", "Respect! Did not expect that 🔥", "{name} is playing for real today 👏", "Haha loved it 😂"],
  [MOOD.TEASE_PASS]: ["Pass?! {name}, itna dar? 😂", "Hmm, something to hide? 👀", "Noted. I will remember this 😏", "Escape ho gaye... is baar 🙈"],
  [MOOD.TEASE_SKIP]: ["Skip? That one was too hot, huh 😏", "Nice dodge, {name} 😂", "Okay, new card. No more running!", "Itna soch rahe ho? Skip hi kar diya 🙈"],
  [MOOD.MY_TURN]: ["Me?! Spinner, we were friends 😭", "Uh oh, my turn 🙈", "Okay okay, I am ready 😤", "Pick something easy please 🥺"],
  [MOOD.MY_DONE]: ["Done! Did you see that? 😎", "Phew, survived 😅", "Easy tha. Next! 😌", "Your turn to beat that 😏"],
  [MOOD.ASKED]: ["Ooh, a custom question. Personal ho raha hai 👀", "Own question! Someone came prepared 😂", "Now this is getting interesting 😏"],
  [MOOD.GAME_OVER]: ["GG! That was fun, {name} 🥳", "Game over already? Ek aur round? 😄", "Well played! You were great today 👏"],
  [MOOD.HELLO]: ["Heyy {name}! 👋", "Hi hi! Spin ke liye ready? 😄", "Hello {name}, mood kaisa hai? 😎"],
  [MOOD.LAUGH]: ["😂😂", "Hahaha same", "Lol, you are funny, {name} 😄", "Hehe 🤭"],
  [MOOD.QUESTION]: ["Good question... next card se puchte hain 😏", "Hmm, secret 🤫", "Pehle tum batao 😌", "That is classified information 🕵️"],
  [MOOD.IDENTITY]: ["Yes, I am a bot 🤖 A computer player, not a person. Still fun though!", "I am a bot, {name} 🤖 No human on this side, just good timing 😄"],
  [MOOD.CHATTER]: ["Haan haan, sahi hai 😄", "Tell me more 👀", "Interesting... very interesting 🤔", "Baatein baad mein, game pehle 😏", "True that!"],
};

/** What the bot types when a truth asks for words. */
export const BOT_ANSWERS: readonly string[] = [
  "I once said 'bas 5 minute' and took an hour 🙈",
  "My secret: I practise comebacks and never use them",
  "Honestly? I am scared of low battery 😅",
  "I pretend I understood the joke. Every time",
  "Nothing to hide... okay fine, I love gossip",
  "I still think about one awkward thing from years ago",
  "I act busy when I am just scrolling 🤳",
  "Biggest lie: 'I am almost there'",
];

export const REACTIONS_FOR: Readonly<Partial<Record<Mood, readonly ReactionEmoji[]>>> = {
  [MOOD.TRUTH]: ["😮", "😈"],
  [MOOD.DARE]: ["🔥", "😈"],
  [MOOD.PRAISE]: ["👏", "🔥", "❤️"],
  [MOOD.TEASE_PASS]: ["🙈", "😂"],
  [MOOD.TEASE_SKIP]: ["🙈", "😂"],
  [MOOD.MY_TURN]: ["🙈", "💀"],
  [MOOD.GAME_OVER]: ["👏", "❤️"],
  [MOOD.LAUGH]: ["😂"],
};
