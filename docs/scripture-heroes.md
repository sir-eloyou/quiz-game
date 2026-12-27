# Scripture heroes: original educational collection

This optional collection features positive role models selected for the classroom. It is not a claim about historical appearance, exact dress, skin tone, or ethnicity. The original fantasy roster and saved IDs remain supported. No new combat actions. The rendered hair, faces, cloth colors and props are original stylized design choices. Existing activity modes and scoring are unchanged. The Scripture collection uses signature outfits and simple waves/bows; color and fantasy accessories are not applied.

- **Nephi** — Courageous builder; side-swept hair, mallet. [1 Nephi 17:9–17](https://www.churchofjesuschrist.org/study/scriptures/bofm/1-ne/17?lang=eng)
- **Lehi** — Faithful guide; long-gray hair, liahona. [1 Nephi 16:10](https://www.churchofjesuschrist.org/study/scriptures/bofm/1-ne/16?lang=eng)
- **Sariah** — Caring and resilient; shawl hair, basket. [1 Nephi 5:1–8](https://www.churchofjesuschrist.org/study/scriptures/bofm/1-ne/5?lang=eng)
- **King Benjamin** — Humble servant-leader; short-gray hair, scroll. [Mosiah 2:7, 14–17](https://www.churchofjesuschrist.org/study/scriptures/bofm/mosiah/2?lang=eng)
- **Ammon** — Faithful servant; tied-back hair, staff. [Alma 17:18–26](https://www.churchofjesuschrist.org/study/scriptures/bofm/alma/17?lang=eng)
- **Helaman** — Encouraging leader; wavy hair, letter. [Alma 56](https://www.churchofjesuschrist.org/study/scriptures/bofm/alma/56?lang=eng)
- **Captain Moroni** — Defender of liberty; cropped hair, banner. [Alma 46:12–13](https://www.churchofjesuschrist.org/study/scriptures/bofm/alma/46?lang=eng)
- **Moroni** — Faithful record keeper; shoulder hair, plates. [Mormon 8:1–5](https://www.churchofjesuschrist.org/study/scriptures/bofm/morm/8?lang=eng)

Nephi's generic mallet, Sariah's basket, Ammon's staff, and clothing/hair design are artistic inferences. Lehi's brass Liahona, Moroni's records and Captain Moroni's cloth banner/armor are text-inspired. King Benjamin's writing, Helaman's letter and the records should not be styled as modern books. No face is a historical reconstruction. The design is not copied from Church images.

Deploy the additive Supabase migration before exposing the collection in live games; do not modify unrelated data. 

Verification: `npm install`, `npm run characters`, `node scripts/check-characters.mjs`, `node scripts/check-scripture-characters.mjs`, and `npm run typecheck`. The new generated GLB files remain ignored as before. Verify the new selector visually on mobile/desktop before production deployment. Deploy the additive SQL migration before the frontend; if the SQL guard detects an unexpected validator, stop, inspect, and adjust rather than overwrite newer game logic.

