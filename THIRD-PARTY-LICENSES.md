# Third-party licenses

Everything in Iambler that came from someone else, what it became here, and the terms it keeps. Full license texts are in `LICENSES/`.

This is a careful reading of the published terms by a non-lawyer.

## Which license covers which file

| Files | License |
| --- | --- |
| `engine/`, `server/`, `pipeline/` | AGPL 3.0 or later, with the attribution term in `NOTICE` |
| `site-data/*.json`, `out/index_en.jsonl`, `out/voice_en.jsonl`, `out/voice_stats.json`, `out/poets.json`, `site-data/word_model.bin`, `reports/` | CC BY-SA 4.0, except the next row |
| `site-data/verse_model.bin`, `site-data/emphasis_en.json` | GPL 3.0 or later, because the training data included timings released under GPL 3 |
| `site-data/synonyms/*.gz` | Each keeps its own wordnet's license, listed below |
| `out/corpus/en.jsonl` | Poems in the public domain in the United States. No new rights are claimed |

## Sources that shaped shipped files

| Source | Credit | License | Used in | What was changed |
| --- | --- | --- | --- | --- |
| [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict) | Carnegie Mellon University, 1993 to 2015 | BSD 2-clause style, `LICENSES/CMUdict.txt` | `en_full.json`, `rhyme_en.json`, both models | Reduced to stress patterns and rhyme endings; missing words added by a model |
| [Helsinki Prosody Corpus](https://github.com/Helsinki-NLP/prosody) | Talman, Suni and colleagues, University of Helsinki; based on LibriTTS | CC BY 4.0, `LICENSES/Helsinki-Prosody-Corpus.txt` | `verse_model.bin`, `emphasis_en.json` | Used for training; averaged by word |
| [Shakespeare and Milton multimodal corpus](https://github.com/manexagirrezabal/shakespeare_milton_multimodal) | Manex Agirrezabal | GPL 3.0, `LICENSES/Shakespeare-Milton-timings.txt` | `verse_model.bin`, `emphasis_en.json` | Sound timings used to measure stress |
| LibriVox recordings | Readers Chris Hughes and Thomas A. Copeland | Public domain | `verse_model.bin`, `emphasis_en.json` | Pitch, loudness and length measured; no audio is included |
| [DISCO, Diachronic Spanish Sonnet Corpus](https://github.com/pruizf/disco) | Ruiz Fabo, Bermúdez Sabel, Martínez Cantón and González-Blanco | CC BY 4.0, `LICENSES/DISCO.txt` | `verse_model.bin`, `site/data/es` | Used for training. 3,216 sonnets are published on the page, with spacing tidied, one death date corrected, and poets known to have died after 1945 left out |
| [Corpus of Czech Verse](https://github.com/versotym/corpusCzechVerse) | Petr Plecháč and Robert Kolár, Institute of Czech Literature | CC BY-SA 4.0, `LICENSES/CC-BY-SA-4.0.txt` | `verse_model.bin` | Used for training |
| [ipa-dict](https://github.com/open-dict-data/ipa-dict) | The Open Dictionary Data project | MIT, `LICENSES/ipa-dict.txt` | `de_full.json`, `es_full.json`, `word_model.bin` | Reduced to stress patterns |
| Dutch entries in ipa-dict | Instituut voor de Nederlandse Taal | CC BY | `word_model.bin` | Used for training |
| Swedish entries in ipa-dict | [Folkets lexikon](https://folkets-lexikon.csc.kth.se/folkets/) | CC BY-SA 2.5 | `word_model.bin` | Used for training |
| [Metrical Tagging in the Wild](https://github.com/tnhaider/metrical-tagging-in-the-wild) and [Gutenberg Poetry Corpus](https://github.com/aparrish/gutenberg-poetry-corpus) | Thomas Haider; texts gathered from Project Gutenberg | Poem texts are public domain in the US; the first repository states no license | `out/corpus/en.jsonl`, English index, `odds_en.json` | Only poem texts and author details were taken, not the annotations. The second was consulted, not used |
| [German Poetry Corpus (DLK)](https://github.com/tnhaider/DLK) | Thomas Haider; texts from the German Text Archive and TextGrid | Texts are old; the repository states no license | `de_full.json`, `odds_de.json`, `verse_model.bin` | Word counts and training only. No German poems are included |
| [Open Multilingual Wordnet](https://github.com/omwn/omw-data) | Francis Bond and Ryan Foster, 2013 | Collection of separately licensed wordnets, below | `site-data/synonyms/` | Repackaged as look-up tables |

## Synonym files

Each file was converted from the wordnet named here. Words are unchanged. Citations are beside the license texts where the wordnet supplies one.

| Wordnet | File | License | Text |
| --- | --- | --- | --- |
| Albanet, Albanian | `als.json.gz` | CC BY 3.0 (chosen; also offered under GPL 3) | `LICENSES/wordnets/als.txt` |
| Arabic WordNet | `arb.json.gz` | CC BY-SA 3.0 | `LICENSES/wordnets/arb.txt` |
| BulTreeBank WordNet, Bulgarian | `bul.json.gz` | CC BY 3.0 | `LICENSES/wordnets/bul.txt` |
| Chinese Open Wordnet | `cmn.json.gz` | WordNet license | `LICENSES/wordnets/cow.txt` |
| Chinese WordNet, Academia Sinica | `qcn.json.gz` | WordNet license | `LICENSES/wordnets/cwn.txt` |
| DanNet, Danish | `dan.json.gz` | WordNet license | `LICENSES/wordnets/dan.txt` |
| Greek Wordnet | `ell.json.gz` | Apache 2.0 | `LICENSES/wordnets/ell.txt` |
| Persian WordNet | `fas.json.gz` | Free for any use, by the author's statement | `LICENSES/wordnets/fas.txt` |
| FinnWordNet | `fin.json.gz` | CC BY 3.0 and WordNet license | `LICENSES/wordnets/fin.txt` |
| WOLF, French | `fra.json.gz` | CeCILL-C | `LICENSES/wordnets/fra.html` |
| Hebrew Wordnet | `heb.json.gz` | WordNet license | `LICENSES/wordnets/heb.txt` |
| Croatian Wordnet | `hrv.json.gz` | CC BY 3.0 | `LICENSES/wordnets/hrv.txt` |
| IceWordNet | `isl.json.gz` | CC BY 3.0 | `LICENSES/wordnets/isl.txt` |
| MultiWordNet, Italian | `ita.json.gz` | CC BY 3.0 | `LICENSES/wordnets/ita.txt` |
| ItalWordNet | `ita_iwn.json.gz` | Open Data Commons Attribution | `LICENSES/wordnets/iwn.txt` |
| Japanese Wordnet, NICT | `jpn.json.gz` | WordNet license | `LICENSES/wordnets/jpn.txt` |
| Multilingual Central Repository: Catalan, Basque, Galician, Spanish | `cat.json.gz`, `eus.json.gz`, `glg.json.gz`, `spa.json.gz` | CC BY 3.0 | `LICENSES/wordnets/mcr.txt` |
| Wordnet Bahasa: Indonesian, Malay | `ind.json.gz`, `zsm.json.gz` | MIT | `LICENSES/wordnets/msa.txt` |
| Open Dutch WordNet | `nld.json.gz` | CC BY-SA 4.0 | `LICENSES/wordnets/nld.txt` |
| Norwegian Wordnet: Bokmål, Nynorsk | `nno.json.gz`, `nob.json.gz` | WordNet license | `LICENSES/wordnets/nor.txt` |
| plWordNet, Polish | `pol.json.gz` | WordNet license | `LICENSES/wordnets/pol.txt` |
| OpenWN-PT, Portuguese | `por.json.gz` | CC BY-SA | `LICENSES/wordnets/por.txt` |
| Romanian Wordnet | `ron.json.gz` | CC BY-SA | `LICENSES/wordnets/ron.txt` |
| Slovak and Lithuanian WordNets | `lit.json.gz`, `slk.json.gz` | CC BY-SA 3.0 (chosen; also offered under AGPL) | `LICENSES/wordnets/slk.txt` |
| sloWNet, Slovene | `slv.json.gz` | CC BY-SA 3.0 | `LICENSES/wordnets/slv.txt` |
| WordNet-SALDO, Swedish | `swe.json.gz` | CC BY 3.0 | `LICENSES/wordnets/swe.txt` |
| Thai Wordnet, NICT | `tha.json.gz` | WordNet license | `LICENSES/wordnets/tha.txt` |
| Open English WordNet, built on Princeton WordNet | `eng.json.gz` | CC BY 4.0 and WordNet license | `LICENSES/wordnets/english-wordnet.md`, `princeton-wordnet.txt` |
| OdeNet, German | `deu.json.gz` | CC BY-SA 4.0 | `LICENSES/wordnets/odenet.txt` |

## Used only to test accuracy

Nothing from these is included, and no model was trained on them.

| Source | License |
| --- | --- |
| [For Better for Verse](https://github.com/waynegraham/for_better_for_verse), University of Virginia | None stated |
| Hand-scanned English and German lines in Metrical Tagging in the Wild | None stated |
| Tagged sample from [Prosodic](https://github.com/quadrismegistus/prosodic) | GPL 3.0 |

## Points to watch

- **Older poems, other countries.** The English poems are public domain in the United States. Some poets died less than 70 years ago, so their work may still be protected elsewhere.
- **Models.** Whether a trained model counts as a derivative of its training data is unsettled. This file takes the cautious view and passes the terms on.
- **A closed or paid edition.** Owning the code does not free the share-alike files. A closed edition would need `verse_model.bin`, `emphasis_en.json`, `word_model.bin` and the share-alike synonym files replaced or relicensed by their owners.

## Fonts in `site/fonts`

Alegreya and Alegreya Sans, by Juan Pablo del Peral for Huerta Tipografica. SIL Open Font License 1.1, full text in `LICENSES/Alegreya-fonts-OFL.txt`. Files come from the @fontsource packages.

## Data in `site/data`

Built from the same dictionaries, word lists and poems listed above, so the same credits and terms apply.
