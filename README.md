# Iambler

*Wander your way to your poetic family.*

**Write here: https://meldjoy.github.io/iambler/**

Meter, rhyme, style labels, synonyms and inspiration search. Nothing here writes or suggests lines.

## In the browser (no install, no packages)
| File | Job |
| --- | --- |
| `engine/scansion.mjs` | Scans a line or poem by rule and flags doubtful syllables |
| `engine/rhyme.mjs` | Rhyme from pronunciation |
| `engine/taxonomy.mjs` | Labels a poem by meter, rhyme, form, stanza and topic |
| `engine/forms.mjs` | Lists poetic forms, says which a draft could become, and coaches a writer who picks one. `pipeline/29_form_eval.mjs` scores it |
| `engine/match.mjs` | `fingerprint()` makes the only thing sent to the server |
| `engine/voice.mjs` | Free-verse habits and phrases that slip into meter |
| `engine/spanish.mjs` | Spanish verse: syllables, sinalefa, rhyme, forms and habits, from spelling alone |
| `engine/models.mjs` | Runs the two stress models in plain JavaScript |
| `site/` | The whole writing page: plain HTML and JavaScript, no server and no build step |
| `site-data/` | Dictionaries, odds, rhyme table, synonyms, models |

```js
import { Lexicon, scanLine } from './engine/scansion.mjs';
const get = u => fetch(u).then(r => r.json());
const lex = new Lexicon({ patterns: await get('site-data/en_full.json'), odds: await get('site-data/odds_en.json') });
const { readings } = scanLine("Shall I compare thee to a summer's day?", lex);
readings[0].metre;   // 'iambic', with .feet, .beats and .shaky beside it
lex.learn('heaven', '1');   // the poet's own choice wins from now on
```
In `*_full.json`, words missing from the source dictionaries were filled in by the word model.

## Server (DigitalOcean)
```
INDEX_DIR=out LANGS=en PORT=8080 ALLOW_ORIGIN=https://meldjoy.github.io SOURCE_URL=https://github.com/meldjoy/iambler node server/server.mjs
```
Needs Node 18 or later and about 1 GB of memory. The English index and poems are in `out/`.
`POST /lineage` with `{"fingerprint":{...},"habits":voice(...).traits}` returns poets near a draft; `pipeline/23_lineage_demo.mjs` shows the whole call.
`POST /match` with `{"lang":"en","fingerprint":{...}}`, `GET /poem?id=...`, `GET /health`.

## Rebuilding
Scripts in `pipeline/` run in number order from this folder and write to `out/`. Clone the sources named at the top of each script into a data folder first. Training needs PyTorch and no graphics card. German files can be rebuilt with 07, 08 and `server/build_index.mjs de`; they are left out here because the source repository states no license.

## Licenses and credit
- Code: AGPL 3.0 or later. Copies and changed versions must show "Based on Iambler by Meldjoy AI LLC". See `NOTICE`.
- Data: mostly CC BY-SA 4.0. `verse_model.bin` and `emphasis_en.json` are GPL 3.0 or later. Each synonym file keeps its own license.
- Every source, its credit and its terms: `THIRD-PARTY-LICENSES.md`.
- Contributions need a signature: `CONTRIBUTING.md`.

The site itself must show these credits too. A page that links to `THIRD-PARTY-LICENSES.md` from its footer is enough for most of them.

## Publish the page

The page in `site/` is static. Every push to `main` that changes it is published by `.github/workflows/pages.yml` (repository Settings, Pages, Source: GitHub Actions). It also works on any other web host. To try it on your own computer, run `python3 -m http.server -d site` and open http://localhost:8000.

`node pipeline/25_build_spanish.mjs` builds the Spanish poems into `site/data/es` (add `TEST=1` to measure the matching). The page's Spanish text is in `site/i18n.js`.

After a change to the meter rules, `node pipeline/26_meter_set.mjs` and `27_meter_eval.mjs` measure them on famous poems, free verse and prose, and `28_relabel.mjs` reads the collection again.

`python3 pipeline/24_build_site.py` rebuilds `site/engine` and `site/data` after a change to `engine/` or the data.

`node pipeline/30_form_index.mjs` lists the clearest examples of each form in `forms.json`; the page uses it to show lines by poets a writer has kept. Run it again after a change to the poems, `engine/forms.mjs` or the meter rules.

## Corrections to forms

When the page names a form wrongly, a reader can press "Wrong form?". The correction stays in their browser until they post it as a GitHub Issue titled `[Forms]`. For a draft it holds only the shape (syllables, beats, rhymes, line breaks) unless the writer chooses to add the lines.

1. Read each `[Forms]` Issue. If it is right, add the label `accepted`. Nothing without that label is used.
2. Run `node pipeline/31_corrections.mjs`. It adds accepted corrections to `corrections/forms.jsonl` and shows which mistakes the rules still make.
3. Change the rules in `engine/forms.mjs`, run it again, and check `29_form_eval.mjs` so a fix for one form does not harm the others.
4. Run `30_form_index.mjs`. Corrected poems move to the right form even if the rules still disagree.

`site/tour.js` is the guided tour. If you add or move a part of the page, check its stop there.

Poems are saved in the writer's own browser (IndexedDB). Nothing a writer types is sent anywhere. If a writer asks about a poetic form, the page loads the opening of that form's Wikipedia article (CC BY-SA 4.0) and cites it; only the form's name is sent. Autosave can be switched off, and "Your poems" can download and load a backup file.

## Feedback

"Send feedback" on the page asks for a kind, a title and a message, then opens a filled-in Issue in this repository. The page itself sends nothing. The writer finishes on GitHub, which needs an account.
