import assert from "node:assert/strict";
import {COURSE_NAMES,PASSAGES,mastered,reviewNeeded,optionsFor,updateProgress,sanitizeProgress} from "../src/app/design-preview/doctrinalMastery.ts";
// Independent canonical reference cross-check, sourced from the official current course list.
const expected=[
"Moses 1:39|Moses 7:18|Abraham 2:9–11|Abraham 3:22–23|Genesis 1:26–27|Genesis 2:24|Genesis 39:9|Exodus 20:3–17|Joshua 24:15|Psalm 24:3–4|Proverbs 3:5–6|Isaiah 1:18|Isaiah 5:20|Isaiah 29:13–14|Isaiah 53:3–5|Isaiah 58:6–7|Isaiah 58:13–14|Jeremiah 1:4–5|Ezekiel 3:16–17|Ezekiel 37:15–17|Daniel 2:44–45|Amos 3:7|Malachi 3:8–10|Malachi 4:5–6",
"Matthew 5:14–16|Matthew 11:28–30|Matthew 16:15–19|Matthew 22:36–39|Luke 2:10–12|Luke 22:19–20|Luke 24:36–39|John 3:5|John 3:16|John 7:17|John 17:3|1 Corinthians 6:19–20|1 Corinthians 11:11|1 Corinthians 15:20–22|1 Corinthians 15:40–42|Ephesians 1:10|Ephesians 2:19–20|2 Thessalonians 2:1–3|2 Timothy 3:15–17|Hebrews 12:9|James 1:5–6|James 2:17–18|1 Peter 4:6|Revelation 20:12",
"1 Nephi 3:7|2 Nephi 2:25|2 Nephi 2:27|2 Nephi 26:33|2 Nephi 28:30|2 Nephi 32:3|2 Nephi 32:8–9|Mosiah 2:17|Mosiah 2:41|Mosiah 3:19|Mosiah 4:9|Mosiah 18:8–10|Alma 7:11–13|Alma 34:9–10|Alma 39:9|Alma 41:10|Helaman 5:12|3 Nephi 11:10–11|3 Nephi 12:48|3 Nephi 27:20|Ether 12:6|Ether 12:27|Moroni 7:45–48|Moroni 10:4–5",
"Joseph Smith—History 1:15–20|Doctrine and Covenants 1:30|Doctrine and Covenants 1:37–38|Doctrine and Covenants 6:36|Doctrine and Covenants 8:2–3|Doctrine and Covenants 13:1|Doctrine and Covenants 18:10–11|Doctrine and Covenants 18:15–16|Doctrine and Covenants 19:16–19|Doctrine and Covenants 21:4–6|Doctrine and Covenants 29:10–11|Doctrine and Covenants 49:15–17|Doctrine and Covenants 58:42–43|Doctrine and Covenants 64:9–11|Doctrine and Covenants 76:22–24|Doctrine and Covenants 82:10|Doctrine and Covenants 84:20–22|Doctrine and Covenants 88:118|Doctrine and Covenants 89:18–21|Doctrine and Covenants 107:8|Doctrine and Covenants 121:36, 41–42|Doctrine and Covenants 130:22–23|Doctrine and Covenants 131:1–4|Doctrine and Covenants 135:3"
];
const ids=new Set();
for(const [i,c] of COURSE_NAMES.entries()){
 assert.equal(PASSAGES[c].map(p=>p.reference).join("|"),expected[i]);
 assert.equal(PASSAGES[c].length,24);
 for(const item of PASSAGES[c]){
  assert(!ids.has(item.id));ids.add(item.id);
  const u=new URL(item.url);assert.equal(u.hostname,"www.churchofjesuschrist.org");assert(u.pathname.startsWith("/study/scriptures/"));assert(u.searchParams.get("id"));assert.equal(u.searchParams.get("lang"),"eng");
  for(const direction of ["meaning","reference"]){const choices=optionsFor(c,item,direction);assert.equal(choices.length,4);assert.equal(new Set(choices.map(o=>o.id)).size,4);assert.equal(new Set(choices.map(o=>o.label)).size,4);assert.equal(choices.filter(o=>o.id===item.id).length,1)}
 }
}
assert.equal(ids.size,96);
let p=updateProgress({},"ot-1","learn");assert(p["ot-1"].learned&&!mastered(p["ot-1"]));
p=updateProgress(p,"ot-1","meaning",false);assert(reviewNeeded(p["ot-1"]));assert(!mastered(p["ot-1"]));
p=updateProgress(p,"ot-1","meaning",true);assert(!reviewNeeded(p["ot-1"]));assert(!mastered(p["ot-1"]));
p=updateProgress(p,"ot-1","reference",true);assert(mastered(p["ot-1"]));
p=updateProgress(p,"ot-1","reference",false);assert(!mastered(p["ot-1"])&&reviewNeeded(p["ot-1"]));
assert.deepEqual(Object.keys(sanitizeProgress({...p,unknown:{learned:true}})),["ot-1"]);
console.log("96 official references; all 192 recall directions; four unique options per item; local learning, mastery, retry and tamper sanitization passed.");
