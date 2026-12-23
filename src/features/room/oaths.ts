/**
 * The swears a game can open with. `promise` finishes the sentence "I swear" / "We swear", so one line serves a
 * single phone and a shared one.
 */
export type Oath = { title: string; promise: string; hinglish: string };

export const OATHS: readonly Oath[] = [
  {
    title: "Mummy ki kasam!",
    promise: "on the last gulab jamun to tell the truth. If a lie slips out, someone else gets my share.",
    hinglish: "Aakhri gulab jamun ki kasam, sach hi niklega. Jhooth bola toh mera hissa kisi aur ka.",
  },
  {
    title: "Phone ki kasam!",
    promise: "on my battery percentage: no lies, no fake stories. May it drop to 1% if I cheat.",
    hinglish: "Meri battery ki kasam, na jhooth na kahani. Cheating ki toh seedha 1%.",
  },
  {
    title: "Court is in session!",
    promise: "to speak the truth, the whole truth, and even the embarrassing part I was planning to skip.",
    hinglish: "Jo kahenge sach kahenge, aur woh sharam wala hissa bhi jo chhupana tha.",
  },
  {
    title: "Pinky promise!",
    promise: "with my little finger, the strongest law known to friends. Break it and the chai is on me.",
    hinglish: "Chhoti ungli wali pakki kasam. Todi toh sabki chai meri taraf se.",
  },
  {
    title: "Filmy kasam!",
    promise: "like a hero in the last scene: full drama, zero lies. Background music not included.",
    hinglish: "Picture ke hero wali kasam: drama poora, jhooth zero.",
  },
  {
    title: "WiFi ki kasam!",
    promise: "to stay honest. If I lie, may my videos buffer forever.",
    hinglish: "Jhooth bola toh meri har video ghoomti hi rahe.",
  },
  {
    title: "Sir pe haath!",
    promise: "with a hand on my own head (nobody else volunteered) to answer honestly and finish my dares.",
    hinglish: "Apne hi sar pe haath rakh ke kasam, kyunki aur koi taiyaar nahi tha.",
  },
  {
    title: "Alarm ki kasam!",
    promise: "to be as honest as my 6 a.m. alarm: loud, painful and impossible to ignore.",
    hinglish: "Subah ke alarm jitna sachcha: chubhega, par rukega nahi.",
  },
  {
    title: "Samosa oath!",
    promise: "by hot samosa and green chutney that what is said here stays here, and what is said is true.",
    hinglish: "Garam samose ki kasam: yahan ki baat yahin rahegi, aur sachchi hogi.",
  },
  {
    title: "Group chat ki kasam!",
    promise: "to tell the truth, knowing my friends will remind me of it for the next ten years.",
    hinglish: "Sach bolenge, chahe dost dus saal tak yaad dilate rahein.",
  },
];

/** The same seed gives the same swear, so everyone in one room reads the same words. */
export function pickOath(seed: string): Oath {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return OATHS[hash % OATHS.length]!;
}
