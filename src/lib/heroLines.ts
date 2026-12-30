// Source-grounded short lines. KJV is a seventeenth-century translation (public-domain edition: https://www.gutenberg.org/ebooks/10).
// Book of Mormon excerpts are checked against the digitized 1830 print edition, not its modern annotations;
// "Inspired reflection" is original copy, not speech falsely attributed to a scriptural person.
import type { CharacterId } from "./characters";
import type {MasteryHeroId} from "./scriptureHeroes";
export type HeroLine={text:string;kind:string;reference?:string;source?:string};
export const HERO_LINES:Record<Exclude<CharacterId,MasteryHeroId>,HeroLine> = {
  "scripture-nephi": {
    "text": "I will go and do the things which the Lord hath commanded.",
    "reference": "1 Nephi 3:7",
    "kind": "1830 Book of Mormon excerpt",
    "source": "https://www.josephsmithpapers.org/paper-summary/book-of-mormon-1830/15"
  },
  "scripture-lehi": {
    "text": "Men are, that they might have joy.",
    "reference": "2 Nephi 2:25",
    "kind": "1830 Book of Mormon excerpt",
    "source": "https://www.josephsmithpapers.org/paper-summary/book-of-mormon-1830/71"
  },
  "scripture-sariah": {
    "text": "The Lord hath protected my sons.",
    "reference": "1 Nephi 5:8",
    "kind": "1830 Book of Mormon excerpt",
    "source": "https://www.josephsmithpapers.org/paper-summary/book-of-mormon-1830/21"
  },
  "scripture-king-benjamin": {
    "text": "Open your ears that ye may hear, and your hearts that ye may understand.",
    "reference": "Mosiah 2:9",
    "kind": "1830 Book of Mormon excerpt",
    "source": "https://www.josephsmithpapers.org/paper-summary/book-of-mormon-1830/162"
  },
  "scripture-ammon": {
    "text": "I will be thy servant.",
    "reference": "Alma 17:25",
    "kind": "1830 Book of Mormon excerpt",
    "source": "https://www.josephsmithpapers.org/paper-summary/book-of-mormon-1830/277"
  },
  "scripture-helaman": {
    "text": "We trust God will deliver us.",
    "reference": "Alma 58:37",
    "kind": "1830 Book of Mormon excerpt",
    "source": "https://www.josephsmithpapers.org/paper-summary/book-of-mormon-1830/399"
  },
  "scripture-captain-moroni": {
    "text": "Come forth in the strength of the Lord.",
    "reference": "Alma 46:20",
    "kind": "1830 Book of Mormon excerpt",
    "source": "https://www.josephsmithpapers.org/paper-summary/book-of-mormon-1830/357"
  },
  "scripture-moroni": {
    "text": "Doubt not, but be believing.",
    "reference": "Mormon 9:27",
    "kind": "1830 Book of Mormon excerpt",
    "source": "https://www.josephsmithpapers.org/paper-summary/book-of-mormon-1830/543"
  },
  "ot-deborah": {
    "text": "I will surely go with thee.",
    "reference": "Judges 4:9",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/judg/4?lang=eng"
  },
  "ot-ruth": {
    "text": "Thy people shall be my people, and thy God my God.",
    "reference": "Ruth 1:16",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/ruth/1?lang=eng"
  },
  "ot-esther": {
    "text": "Use courage to stand up for others.",
    "reference": "Esther 4:15–16",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/esth/4?lang=eng"
  },
  "ot-hannah": {
    "text": "My heart rejoiceth in the Lord.",
    "reference": "1 Samuel 2:1",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/1-sam/2?lang=eng"
  },
  "ot-abigail": {
    "text": "Choose peace instead of getting even.",
    "reference": "1 Samuel 25:24–31",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/1-sam/25?lang=eng"
  },
  "ot-miriam": {
    "text": "Sing ye to the Lord.",
    "reference": "Exodus 15:21",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/ex/15?lang=eng"
  },
  "ot-moses": {
    "text": "Fear ye not, stand still, and see the salvation of the Lord.",
    "reference": "Exodus 14:13",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/ex/14?lang=eng"
  },
  "ot-joshua": {
    "text": "As for me and my house, we will serve the Lord.",
    "reference": "Joshua 24:15",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/josh/24?lang=eng"
  },
  "ot-samuel": {
    "text": "Speak; for thy servant heareth.",
    "reference": "1 Samuel 3:10",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/1-sam/3?lang=eng"
  },
  "ot-david": {
    "text": "The Lord is my shepherd; I shall not want.",
    "reference": "Psalm 23:1",
    "kind": "KJV psalm attributed to David",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/ps/23?lang=eng"
  },
  "ot-joseph": {
    "text": "God meant it unto good.",
    "reference": "Genesis 50:20",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/gen/50?lang=eng"
  },
  "ot-daniel": {
    "text": "Blessed be the name of God for ever and ever.",
    "reference": "Daniel 2:20",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/ot/dan/2?lang=eng"
  },
  "nt-mary-magdalene": {
    "text": "Share the good news with faith and hope.",
    "reference": "John 20:18",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/john/20?lang=eng"
  },
  "nt-martha": {
    "text": "Yea, Lord: I believe that thou art the Christ.",
    "reference": "John 11:27",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/john/11?lang=eng"
  },
  "nt-lydia": {
    "text": "Come into my house, and abide there.",
    "reference": "Acts 16:15",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/acts/16?lang=eng"
  },
  "nt-priscilla": {
    "text": "Help one another understand the way of God.",
    "reference": "Acts 18:26",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/acts/18?lang=eng"
  },
  "nt-phoebe": {
    "text": "Be ready to help someone who needs you.",
    "reference": "Romans 16:1–2",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/rom/16?lang=eng"
  },
  "nt-tabitha": {
    "text": "Make something kind for someone in need.",
    "reference": "Acts 9:36–39",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/acts/9?lang=eng"
  },
  "nt-peter": {
    "text": "Thou hast the words of eternal life.",
    "reference": "John 6:68",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/john/6?lang=eng"
  },
  "nt-paul": {
    "text": "I can do all things through Christ which strengtheneth me.",
    "reference": "Philippians 4:13",
    "kind": "KJV excerpt",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/philip/4?lang=eng"
  },
  "nt-john": {
    "text": "We love him, because he first loved us.",
    "reference": "1 John 4:19",
    "kind": "KJV letter traditionally attributed to John",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/1-jn/4?lang=eng"
  },
  "nt-matthew": {
    "text": "Be willing to follow the call to do good.",
    "reference": "Matthew 9:9",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/matt/9?lang=eng"
  },
  "nt-timothy": {
    "text": "Keep learning from the scriptures each day.",
    "reference": "2 Timothy 3:14–15",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/2-tim/3?lang=eng"
  },
  "nt-barnabas": {
    "text": "Encourage someone to stay faithful today.",
    "reference": "Acts 11:23–24",
    "kind": "Inspired reflection",
    "source": "https://www.churchofjesuschrist.org/study/scriptures/nt/acts/11?lang=eng"
  },
  "fox": {
    "text": "Be curious and keep exploring.",
    "kind": "Original hero encouragement"
  },
  "panda": {
    "text": "Kindness makes every team stronger.",
    "kind": "Original hero encouragement"
  },
  "dino": {
    "text": "Big progress begins with one step.",
    "kind": "Original hero encouragement"
  },
  "robot": {
    "text": "Try again; each mistake teaches something.",
    "kind": "Original hero encouragement"
  },
  "cat": {
    "text": "Take your time and think carefully.",
    "kind": "Original hero encouragement"
  },
  "penguin": {
    "text": "Keep going, even when the path is slippery.",
    "kind": "Original hero encouragement"
  },
  "frog": {
    "text": "Leap into learning with courage.",
    "kind": "Original hero encouragement"
  },
  "astronaut": {
    "text": "Ask big questions and discover new ideas.",
    "kind": "Original hero encouragement"
  },
  "bunny": {
    "text": "Small steps can lead to great things.",
    "kind": "Original hero encouragement"
  },
  "bear": {
    "text": "Be strong enough to help others.",
    "kind": "Original hero encouragement"
  },
  "bee": {
    "text": "Work together and make good things happen.",
    "kind": "Original hero encouragement"
  },
  "mouse": {
    "text": "Even a little effort makes a difference.",
    "kind": "Original hero encouragement"
  },
  "dragon": {
    "text": "Use your strength to lift others.",
    "kind": "Original hero encouragement"
  },
  "deer": {
    "text": "Move forward with grace and patience.",
    "kind": "Original hero encouragement"
  },
  "shark": {
    "text": "Stay focused and keep learning.",
    "kind": "Original hero encouragement"
  },
  "owl": {
    "text": "Wisdom grows when you listen.",
    "kind": "Original hero encouragement"
  },
  "lotus": {
    "text": "Grow gently, one day at a time.",
    "kind": "Original hero encouragement"
  },
  "comet": {
    "text": "Keep your curiosity shining.",
    "kind": "Original hero encouragement"
  },
  "frost": {
    "text": "Stay calm and make your next best choice.",
    "kind": "Original hero encouragement"
  },
  "sun": {
    "text": "Let your kindness brighten someone's day.",
    "kind": "Original hero encouragement"
  }
};
export function heroLine(id:CharacterId){return HERO_LINES[id==="mastery-esther-courage"?"ot-esther":id==="mastery-moses-covenant"?"ot-moses":id==="mastery-paul-witness"?"nt-paul":id]}
