// Verified current official Doctrinal Mastery Core Document course references (24 per course).
// All study meanings are original paraphrases, never verbatim scripture or Church key phrases.
export const COURSE_NAMES = ["Old Testament","New Testament","Book of Mormon","Doctrine and Covenants"] as const;
export type Course = typeof COURSE_NAMES[number];
export const CORE_SOURCE = "https://www.churchofjesuschrist.org/study/manual/doctrinal-mastery-core-document-2023/doctrinal-mastery-passages-and-key-phrases?lang=eng";
export const TRAINING_SOURCE = "https://www.churchofjesuschrist.org/study/manual/seminary-curriculum-training-2026/04-doctrinal-mastery-training?lang=eng";
export type MasteryPassage = {id:string;reference:string;meaning:string;url:string};
export const PASSAGES: Record<Course, MasteryPassage[]> = {
  "Old Testament": [
    {
      "id": "ot-1",
      "reference": "Moses 1:39",
      "meaning": "God's purpose is to help humanity gain eternal life.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/pgp/moses/1?id=p39&lang=eng"
    },
    {
      "id": "ot-2",
      "reference": "Moses 7:18",
      "meaning": "Zion is a community united in purpose and righteousness.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/pgp/moses/7?id=p18&lang=eng"
    },
    {
      "id": "ot-3",
      "reference": "Abraham 2:9–11",
      "meaning": "Abraham's descendants are promised a role in blessing nations through priesthood service.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/pgp/abr/2?id=p9-p11&lang=eng"
    },
    {
      "id": "ot-4",
      "reference": "Abraham 3:22–23",
      "meaning": "God's children existed as spirits before earthly life.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/pgp/abr/3?id=p22-p23&lang=eng"
    },
    {
      "id": "ot-5",
      "reference": "Genesis 1:26–27",
      "meaning": "Human beings are created to resemble God.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/gen/1?id=p26-p27&lang=eng"
    },
    {
      "id": "ot-6",
      "reference": "Genesis 2:24",
      "meaning": "Marriage joins spouses in a devoted union.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/gen/2?id=p24&lang=eng"
    },
    {
      "id": "ot-7",
      "reference": "Genesis 39:9",
      "meaning": "Joseph resisted temptation because he would not betray God.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/gen/39?id=p9&lang=eng"
    },
    {
      "id": "ot-8",
      "reference": "Exodus 20:3–17",
      "meaning": "God gave commandments governing worship and treatment of others.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/ex/20?id=p3-p17&lang=eng"
    },
    {
      "id": "ot-9",
      "reference": "Joshua 24:15",
      "meaning": "Joshua invites people to make a deliberate choice to serve God.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/josh/24?id=p15&lang=eng"
    },
    {
      "id": "ot-10",
      "reference": "Psalm 24:3–4",
      "meaning": "Approaching God's holy presence calls for inward and outward purity.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/ps/24?id=p3-p4&lang=eng"
    },
    {
      "id": "ot-11",
      "reference": "Proverbs 3:5–6",
      "meaning": "Rely on God's wisdom to guide decisions rather than depending solely on yourself.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/prov/3?id=p5-p6&lang=eng"
    },
    {
      "id": "ot-12",
      "reference": "Isaiah 1:18",
      "meaning": "God offers cleansing from sin through repentance.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/isa/1?id=p18&lang=eng"
    },
    {
      "id": "ot-13",
      "reference": "Isaiah 5:20",
      "meaning": "Do not reverse moral values by treating wrongdoing as virtue.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/isa/5?id=p20&lang=eng"
    },
    {
      "id": "ot-14",
      "reference": "Isaiah 29:13–14",
      "meaning": "God promises a remarkable restoration despite empty religious observance.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/isa/29?id=p13-p14&lang=eng"
    },
    {
      "id": "ot-15",
      "reference": "Isaiah 53:3–5",
      "meaning": "The Savior bears human suffering and makes healing possible.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/isa/53?id=p3-p5&lang=eng"
    },
    {
      "id": "ot-16",
      "reference": "Isaiah 58:6–7",
      "meaning": "A sincere fast includes compassion, liberation, and caring for those in need.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/isa/58?id=p6-p7&lang=eng"
    },
    {
      "id": "ot-17",
      "reference": "Isaiah 58:13–14",
      "meaning": "Honor the Sabbath as a joyful day devoted to God.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/isa/58?id=p13-p14&lang=eng"
    },
    {
      "id": "ot-18",
      "reference": "Jeremiah 1:4–5",
      "meaning": "God knew Jeremiah before birth and appointed him to prophetic service.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/jer/1?id=p4-p5&lang=eng"
    },
    {
      "id": "ot-19",
      "reference": "Ezekiel 3:16–17",
      "meaning": "A prophet has a responsibility to warn and guide God's people.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/ezek/3?id=p16-p17&lang=eng"
    },
    {
      "id": "ot-20",
      "reference": "Ezekiel 37:15–17",
      "meaning": "Two records become united, understood here as the Bible and Book of Mormon.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/ezek/37?id=p15-p17&lang=eng"
    },
    {
      "id": "ot-21",
      "reference": "Daniel 2:44–45",
      "meaning": "God will establish an enduring kingdom beyond earthly empires.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/dan/2?id=p44-p45&lang=eng"
    },
    {
      "id": "ot-22",
      "reference": "Amos 3:7",
      "meaning": "God communicates His purposes through prophets.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/amos/3?id=p7&lang=eng"
    },
    {
      "id": "ot-23",
      "reference": "Malachi 3:8–10",
      "meaning": "Faithful tithing is associated with blessings from God.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/mal/3?id=p8-p10&lang=eng"
    },
    {
      "id": "ot-24",
      "reference": "Malachi 4:5–6",
      "meaning": "Elijah's mission connects generations of families.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/ot/mal/4?id=p5-p6&lang=eng"
    }
  ],
  "New Testament": [
    {
      "id": "nt-1",
      "reference": "Matthew 5:14–16",
      "meaning": "Let good actions reflect faith and lead others toward God.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/matt/5?id=p14-p16&lang=eng"
    },
    {
      "id": "nt-2",
      "reference": "Matthew 11:28–30",
      "meaning": "Jesus invites people who feel burdened to receive rest from Him.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/matt/11?id=p28-p30&lang=eng"
    },
    {
      "id": "nt-3",
      "reference": "Matthew 16:15–19",
      "meaning": "Peter testifies of Christ and receives authority to lead His kingdom.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/matt/16?id=p15-p19&lang=eng"
    },
    {
      "id": "nt-4",
      "reference": "Matthew 22:36–39",
      "meaning": "Love for God and other people is central to discipleship.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/matt/22?id=p36-p39&lang=eng"
    },
    {
      "id": "nt-5",
      "reference": "Luke 2:10–12",
      "meaning": "Angels announce the Savior's birth to shepherds.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/luke/2?id=p10-p12&lang=eng"
    },
    {
      "id": "nt-6",
      "reference": "Luke 22:19–20",
      "meaning": "The sacrament helps followers remember Jesus and His sacrifice.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/luke/22?id=p19-p20&lang=eng"
    },
    {
      "id": "nt-7",
      "reference": "Luke 24:36–39",
      "meaning": "The resurrected Jesus demonstrates that He has a physical body.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/luke/24?id=p36-p39&lang=eng"
    },
    {
      "id": "nt-8",
      "reference": "John 3:5",
      "meaning": "Entering God's kingdom involves spiritual rebirth through water and the Spirit.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/john/3?id=p5&lang=eng"
    },
    {
      "id": "nt-9",
      "reference": "John 3:16",
      "meaning": "God's love motivates Him to give His Son for humanity's salvation.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/john/3?id=p16&lang=eng"
    },
    {
      "id": "nt-10",
      "reference": "John 7:17",
      "meaning": "Putting God's teachings into practice helps a person recognize their truth.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/john/7?id=p17&lang=eng"
    },
    {
      "id": "nt-11",
      "reference": "John 17:3",
      "meaning": "Eternal life involves knowing the Father and Jesus Christ.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/john/17?id=p3&lang=eng"
    },
    {
      "id": "nt-12",
      "reference": "1 Corinthians 6:19–20",
      "meaning": "Treat your body with respect because it is sacred.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/1-cor/6?id=p19-p20&lang=eng"
    },
    {
      "id": "nt-13",
      "reference": "1 Corinthians 11:11",
      "meaning": "Men and women depend on one another in God's plan.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/1-cor/11?id=p11&lang=eng"
    },
    {
      "id": "nt-14",
      "reference": "1 Corinthians 15:20–22",
      "meaning": "Christ's Resurrection makes resurrection possible for all humanity.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/1-cor/15?id=p20-p22&lang=eng"
    },
    {
      "id": "nt-15",
      "reference": "1 Corinthians 15:40–42",
      "meaning": "Resurrected beings can inherit differing degrees of heavenly glory.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/1-cor/15?id=p40-p42&lang=eng"
    },
    {
      "id": "nt-16",
      "reference": "Ephesians 1:10",
      "meaning": "God will gather all things together under Christ.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/eph/1?id=p10&lang=eng"
    },
    {
      "id": "nt-17",
      "reference": "Ephesians 2:19–20",
      "meaning": "Christ is central to a Church founded on apostles and prophets.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/eph/2?id=p19-p20&lang=eng"
    },
    {
      "id": "nt-18",
      "reference": "2 Thessalonians 2:1–3",
      "meaning": "A departure from the faith is foretold before Christ's return.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/2-thes/2?id=p1-p3&lang=eng"
    },
    {
      "id": "nt-19",
      "reference": "2 Timothy 3:15–17",
      "meaning": "Scripture teaches and prepares people for righteous living and salvation.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/2-tim/3?id=p15-p17&lang=eng"
    },
    {
      "id": "nt-20",
      "reference": "Hebrews 12:9",
      "meaning": "God is the Father of our spirits.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/heb/12?id=p9&lang=eng"
    },
    {
      "id": "nt-21",
      "reference": "James 1:5–6",
      "meaning": "Seek wisdom from God through sincere faith and prayer.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/james/1?id=p5-p6&lang=eng"
    },
    {
      "id": "nt-22",
      "reference": "James 2:17–18",
      "meaning": "Genuine faith shows itself through action.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/james/2?id=p17-p18&lang=eng"
    },
    {
      "id": "nt-23",
      "reference": "1 Peter 4:6",
      "meaning": "The message of salvation is also offered to those who have died.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/1-pet/4?id=p6&lang=eng"
    },
    {
      "id": "nt-24",
      "reference": "Revelation 20:12",
      "meaning": "People are judged according to how they have lived.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/nt/rev/20?id=p12&lang=eng"
    }
  ],
  "Book of Mormon": [
    {
      "id": "bom-1",
      "reference": "1 Nephi 3:7",
      "meaning": "Nephi trusts that God provides a way to obey His commandments.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/1-ne/3?id=p7&lang=eng"
    },
    {
      "id": "bom-2",
      "reference": "2 Nephi 2:25",
      "meaning": "The Fall makes mortal life and the possibility of joy part of God's plan.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/2-ne/2?id=p25&lang=eng"
    },
    {
      "id": "bom-3",
      "reference": "2 Nephi 2:27",
      "meaning": "People have agency to choose freedom through Christ or captivity through sin.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/2-ne/2?id=p27&lang=eng"
    },
    {
      "id": "bom-4",
      "reference": "2 Nephi 26:33",
      "meaning": "God welcomes everyone without distinction.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/2-ne/26?id=p33&lang=eng"
    },
    {
      "id": "bom-5",
      "reference": "2 Nephi 28:30",
      "meaning": "God teaches truth progressively as people are ready to receive it.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/2-ne/28?id=p30&lang=eng"
    },
    {
      "id": "bom-6",
      "reference": "2 Nephi 32:3",
      "meaning": "Study Christ's teachings deeply to find guidance for your actions.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/2-ne/32?id=p3&lang=eng"
    },
    {
      "id": "bom-7",
      "reference": "2 Nephi 32:8–9",
      "meaning": "Pray consistently and seek God's direction in what you do.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/2-ne/32?id=p8-p9&lang=eng"
    },
    {
      "id": "bom-8",
      "reference": "Mosiah 2:17",
      "meaning": "Helping other people is a way of serving God.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/mosiah/2?id=p17&lang=eng"
    },
    {
      "id": "bom-9",
      "reference": "Mosiah 2:41",
      "meaning": "Following God's commandments brings spiritual and lasting blessings.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/mosiah/2?id=p41&lang=eng"
    },
    {
      "id": "bom-10",
      "reference": "Mosiah 3:19",
      "meaning": "Through Christ, people can leave selfish tendencies behind and become saints.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/mosiah/3?id=p19&lang=eng"
    },
    {
      "id": "bom-11",
      "reference": "Mosiah 4:9",
      "meaning": "Trust God's infinite wisdom and recognize the limits of human understanding.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/mosiah/4?id=p9&lang=eng"
    },
    {
      "id": "bom-12",
      "reference": "Mosiah 18:8–10",
      "meaning": "Baptism expresses a commitment to God and to helping others.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/mosiah/18?id=p8-p10&lang=eng"
    },
    {
      "id": "bom-13",
      "reference": "Alma 7:11–13",
      "meaning": "Christ experienced suffering and temptation so He can help and redeem humanity.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/alma/7?id=p11-p13&lang=eng"
    },
    {
      "id": "bom-14",
      "reference": "Alma 34:9–10",
      "meaning": "An eternal atoning sacrifice is necessary for humanity's redemption.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/alma/34?id=p9-p10&lang=eng"
    },
    {
      "id": "bom-15",
      "reference": "Alma 39:9",
      "meaning": "Resist immoral desires, repent, and turn from harmful behavior.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/alma/39?id=p9&lang=eng"
    },
    {
      "id": "bom-16",
      "reference": "Alma 41:10",
      "meaning": "Wrongdoing does not bring lasting happiness.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/alma/41?id=p10&lang=eng"
    },
    {
      "id": "bom-17",
      "reference": "Helaman 5:12",
      "meaning": "Building life on Christ provides stability during adversity.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/hel/5?id=p12&lang=eng"
    },
    {
      "id": "bom-18",
      "reference": "3 Nephi 11:10–11",
      "meaning": "The risen Savior testifies that He faithfully carried out the Father's will.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/3-ne/11?id=p10-p11&lang=eng"
    },
    {
      "id": "bom-19",
      "reference": "3 Nephi 12:48",
      "meaning": "Jesus invites disciples to become more like Him and the Father.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/3-ne/12?id=p48&lang=eng"
    },
    {
      "id": "bom-20",
      "reference": "3 Nephi 27:20",
      "meaning": "Repentance, baptism, and the Holy Ghost lead toward sanctification.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/3-ne/27?id=p20&lang=eng"
    },
    {
      "id": "bom-21",
      "reference": "Ether 12:6",
      "meaning": "Spiritual confirmation can come after faith has been tested.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/ether/12?id=p6&lang=eng"
    },
    {
      "id": "bom-22",
      "reference": "Ether 12:27",
      "meaning": "Christ helps humble people turn weakness into strength.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/ether/12?id=p27&lang=eng"
    },
    {
      "id": "bom-23",
      "reference": "Moroni 7:45–48",
      "meaning": "Christlike charity involves patience, kindness, and enduring love.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/moro/7?id=p45-p48&lang=eng"
    },
    {
      "id": "bom-24",
      "reference": "Moroni 10:4–5",
      "meaning": "Seeking truth sincerely through faith and prayer invites confirmation by the Holy Ghost.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/bofm/moro/10?id=p4-p5&lang=eng"
    }
  ],
  "Doctrine and Covenants": [
    {
      "id": "dc-1",
      "reference": "Joseph Smith—History 1:15–20",
      "meaning": "Joseph Smith recounts seeing the Father and the Son in the First Vision.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/pgp/js-h/1?id=p15-p20&lang=eng"
    },
    {
      "id": "dc-2",
      "reference": "Doctrine and Covenants 1:30",
      "meaning": "The Lord identifies the restored Church as His living Church.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/1?id=p30&lang=eng"
    },
    {
      "id": "dc-3",
      "reference": "Doctrine and Covenants 1:37–38",
      "meaning": "God's words carry authority when spoken through His authorized servants.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/1?id=p37-p38&lang=eng"
    },
    {
      "id": "dc-4",
      "reference": "Doctrine and Covenants 6:36",
      "meaning": "Focus your thoughts on Christ instead of yielding to doubt and fear.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/6?id=p36&lang=eng"
    },
    {
      "id": "dc-5",
      "reference": "Doctrine and Covenants 8:2–3",
      "meaning": "The Holy Ghost can communicate to both thoughts and feelings.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/8?id=p2-p3&lang=eng"
    },
    {
      "id": "dc-6",
      "reference": "Doctrine and Covenants 13:1",
      "meaning": "The Aaronic Priesthood includes authority for repentance, baptism, and angelic ministry.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/13?id=p1&lang=eng"
    },
    {
      "id": "dc-7",
      "reference": "Doctrine and Covenants 18:10–11",
      "meaning": "Every soul has profound value, shown by Christ's sacrifice.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/18?id=p10-p11&lang=eng"
    },
    {
      "id": "dc-8",
      "reference": "Doctrine and Covenants 18:15–16",
      "meaning": "Helping others come to Christ can bring great joy.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/18?id=p15-p16&lang=eng"
    },
    {
      "id": "dc-9",
      "reference": "Doctrine and Covenants 19:16–19",
      "meaning": "Jesus describes suffering on behalf of humanity so people can repent.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/19?id=p16-p19&lang=eng"
    },
    {
      "id": "dc-10",
      "reference": "Doctrine and Covenants 21:4–6",
      "meaning": "Receive prophetic guidance with patience and faith.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/21?id=p4-p6&lang=eng"
    },
    {
      "id": "dc-11",
      "reference": "Doctrine and Covenants 29:10–11",
      "meaning": "Christ will return in glory and reign in righteousness on earth.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/29?id=p10-p11&lang=eng"
    },
    {
      "id": "dc-12",
      "reference": "Doctrine and Covenants 49:15–17",
      "meaning": "Marriage has a sacred place in God's plan.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/49?id=p15-p17&lang=eng"
    },
    {
      "id": "dc-13",
      "reference": "Doctrine and Covenants 58:42–43",
      "meaning": "Genuine repentance includes confession and abandoning sin, bringing forgiveness.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/58?id=p42-p43&lang=eng"
    },
    {
      "id": "dc-14",
      "reference": "Doctrine and Covenants 64:9–11",
      "meaning": "Disciples are commanded to forgive others.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/64?id=p9-p11&lang=eng"
    },
    {
      "id": "dc-15",
      "reference": "Doctrine and Covenants 76:22–24",
      "meaning": "The witnesses testify of Jesus Christ as the living Creator.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/76?id=p22-p24&lang=eng"
    },
    {
      "id": "dc-16",
      "reference": "Doctrine and Covenants 82:10",
      "meaning": "God promises to honor His commitments when people obey Him.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/82?id=p10&lang=eng"
    },
    {
      "id": "dc-17",
      "reference": "Doctrine and Covenants 84:20–22",
      "meaning": "Sacred priesthood ordinances reveal divine power to people.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/84?id=p20-p22&lang=eng"
    },
    {
      "id": "dc-18",
      "reference": "Doctrine and Covenants 88:118",
      "meaning": "Pursue learning through both diligent study and faith.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/88?id=p118&lang=eng"
    },
    {
      "id": "dc-19",
      "reference": "Doctrine and Covenants 89:18–21",
      "meaning": "Following the Word of Wisdom carries promised blessings of health and wisdom.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/89?id=p18-p21&lang=eng"
    },
    {
      "id": "dc-20",
      "reference": "Doctrine and Covenants 107:8",
      "meaning": "The Melchizedek Priesthood presides over spiritual matters.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/107?id=p8&lang=eng"
    },
    {
      "id": "dc-21",
      "reference": "Doctrine and Covenants 121:36, 41–42",
      "meaning": "Priesthood influence relies on righteousness, gentleness, and sincere love rather than force.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/121?id=p36,p41-p42&lang=eng"
    },
    {
      "id": "dc-22",
      "reference": "Doctrine and Covenants 130:22–23",
      "meaning": "The Father and Son have physical bodies while the Holy Ghost is a spirit.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/130?id=p22-p23&lang=eng"
    },
    {
      "id": "dc-23",
      "reference": "Doctrine and Covenants 131:1–4",
      "meaning": "Eternal marriage covenants relate to the highest degree of celestial glory.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/131?id=p1-p4&lang=eng"
    },
    {
      "id": "dc-24",
      "reference": "Doctrine and Covenants 135:3",
      "meaning": "Joseph Smith's prophetic work included translating and introducing the Book of Mormon.",
      "url": "https://www.churchofjesuschrist.org/study/scriptures/dc-testament/dc/135?id=p3&lang=eng"
    }
  ]
};

export type Direction = "meaning"|"reference";
export type StudyStatus = {learned?:boolean;meaning?:boolean;reference?:boolean;meaningReview?:boolean;referenceReview?:boolean};
export type Progress = Record<string,StudyStatus>;
export function mastered(status?:StudyStatus){return Boolean(status?.meaning&&status?.reference&&!status.meaningReview&&!status.referenceReview)}
export function reviewNeeded(status?:StudyStatus){return Boolean(status?.meaningReview||status?.referenceReview)}
export function optionsFor(course:Course,item:MasteryPassage,direction:Direction){
 const pool=PASSAGES[course], index=pool.findIndex(p=>p.id===item.id);
 const others=[1,7,13].map(offset=>pool[(index+offset)%pool.length]);
 const choices=[...others];choices.splice(index%4,0,item);
 return choices.map(p=>({id:p.id,label:p[direction]}));
}
export function updateProgress(progress:Progress,id:string,action:"learn"|Direction,correct=true):Progress{
 const previous=progress[id]??{};
 if(action==="learn")return {...progress,[id]:{...previous,learned:true}};
 const review=action==="meaning"?"meaningReview":"referenceReview";
 return {...progress,[id]:{...previous,[review]:!correct,...(correct?{[action]:true,learned:true}:{})}};
}
export const STORAGE_KEY="covenant-quest-doctrinal-mastery-v1";
export function sanitizeProgress(value:unknown):Progress{
 const valid=new Set(Object.values(PASSAGES).flat().map(p=>p.id));
 if(!value||typeof value!=="object")return {};
 const cleaned:Progress={};
 for(const [id,raw] of Object.entries(value)){if(!valid.has(id)||!raw||typeof raw!=="object")continue;
  const item=raw as StudyStatus;
  cleaned[id]={learned:item.learned===true,meaning:item.meaning===true,reference:item.reference===true,meaningReview:item.meaningReview===true,referenceReview:item.referenceReview===true};
 }
 return cleaned;
}
