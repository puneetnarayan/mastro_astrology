# Astrology charts

A private, single-user web app for astrological charts. It is an independent implementation, not affiliated with Mastro Software, and contains none of Mastro's code, texts, artwork or databases.

## Phase 1 (v1.0)
- Natal charts with 18 house systems, tropical or sidereal zodiac, adjustable points, aspects and orbs
- Chart databases, city search, automatic historical time differences, LMT, LAT and manual offsets
- Positions, houses, aspect grid and aspect list; print, PNG and SVG

## Phase 2 (v2.0): forecasting
- One or two extra wheels: transits, secondary and tertiary progressions, solar arc, profections, symbolic directions, solar returns, synastry
- Time navigation (arrow keys, H and M with Shift for backwards, N for now), animation, and dragging a planet to find the date
- Date search for aspects, ingresses, house cusps, stations, lunar phases and angles; primary directions; solar return report; relocation; saved events

## Phase 3 (v3.0): tables and specialist tools
- Midpoints and trees, 90° dial, harmonics, patterns, derived houses, elements and houses, dominance
- Dignities, Almutens, lots, Firdar, Vimshottari dasha, Vedic charts (D1 and D9)
- Declinations, planes, fixed stars, planetary nodes, Uranian planets, planetary hours, lunations, eclipses, ephemeris, date conversion

## Phase 4 (v4.0): search and curves
- Dynamic aspectarium for any pair of wheels: draw chosen aspects, resonances and repetitions, parallels, timeline of a transit
- Aspect scan over up to 50 years for seven methods, with changes of sign and house, stations and CSV export
- Transiting midpoints by theme or planet; forecast curves with maximums, timeline and saved sets

## Phase 5 (v5.0): interpretation and event questions
Not built: AI reports, which need a paid key.

Built:
- Event question: choose a question (marriage, children, job, property, travel and so on) and a period, and see ranked date windows with the reasons for each
  - Uses the house, its ruler and natural significators of the question, not planets alone, with separate Western and Vedic readings
  - Shows the natal condition, then finds periods (Dasha, Firdar, profection), slow progressions, directions and transits; fast factors only narrow the date and never create a window alone
  - Ranks a window by how many independent methods agree and how rare that is for the same native over a long span, not by adding up points
  - Shows strength and easy or difficult tone separately, and how far the result holds if the birth time is some minutes out
- Life event check: enter past events, fix the rules first, then compare hits with random dates; the result is shown even when it is no better than chance
- Keywords and synthesis for the natal chart and for moving wheels
  - All texts and keywords are original; none come from Mastro
  - Keywords are rated by how unlikely it is to meet them that often, given how common they are in our texts, and similar words are grouped beneath the strongest
  - Click a keyword for its signature (the factors that contain it), or a factor for its keywords
- Phrase editor: replace any text or its keywords, and restore the standard ones
- Backup and restore of preferences and own texts (charts are not included)
- Keyboard shortcuts: press `?` for the list
- No forecast of death, illness, or medical, legal or financial outcomes

## Accuracy
`npm test` compares results with 82 orbs printed by Mastro 8.0.2 for three public charts (within 0.01°) and with the independent `astronomy-engine` library.
Forecasting is checked against `astronomy-engine` (phases, equinox, sunrise), Swiss Ephemeris house cusps, and the examples in Mastro's user guide for symbolic directions.
Lunations, eclipses, sunrise, horizontal positions and the Moon's phase are checked against `astronomy-engine`.
`tests/mastro.test.ts` compares results with the tables printed in the screenshots of Mastro's own guide:
- The guide does not state the birth data of its examples, so the moment (and for Paris the place) was fitted to the printed values.
- Annual directions, Firdar, dominance and Almuten agree in every row that was compared. Firdar dates can differ by a day.
- Primary directions (semi-arc, in mundo): conjunctions, the Descendant and aspects among the Moon, Mercury, Mars and Jupiter agree within 0.02°. The other 16 of the 26 rows shown (aspects with Venus or Saturn, and converse Jupiter to Mercury) do not, and we do not know Mastro's rule for them.
- Naibod dates: Mastro places them before Ptolemy's, ours after. Ours is the usual key (0°59′08″ of arc for one year).
- Lots: only the formula of Fortune, day and night, is confirmed.

Scans are checked against dense sampling with `astronomy-engine`, and resonance rules against the examples in Mastro's guide. Themes, weights and scores of the forecast curves, and the midpoints in each theme, are our own: they will not match Mastro.
The life event check was tried on 600 random events in 60 made-up charts: it called the result better than chance in 5% of cases at the 5% level, as it should. The rules for event questions follow tradition, but their selection and orbs are our own and are not shown to predict events.
Keyword scores measure repetition in our own texts and treat factors as independent, which they are not entirely. They rank words; they do not show that a description is true, and they will not match Mastro.
Data files cover 1800-2399; other dates use the built-in Moshier ephemeris.
Time zone records before 1970 can be incomplete, so check old birth times.

## Run locally
Needs Node 24 and Postgres.

```bash
npm install
cp .env.example .env.local
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/mastro
npm run cities && npm run migrate && npm run dev
```

The account is created at `/setup#CODE`, where the SHA-256 hash of `CODE` is a row in `setup_code`. It works once.

## Deployment
Only `main` deploys, always to production. Previews are disabled in the Vercel project settings (`previewDeploymentsDisabled`). `/api/health` reports whether a deployment works. Database migrations run at the end of each production build.

## Licences
- This project: AGPL-3.0-or-later (required by Swiss Ephemeris)
- Swiss Ephemeris, code and `ephe/` data files: (c) Astrodienst AG, used under the AGPL
- Fixed stars: `sefstars.txt` from the Swiss Ephemeris repository, same licence
- City data: GeoNames, CC BY 4.0
- Symbols: outlines from Noto Sans Symbols, SIL Open Font License 1.1
