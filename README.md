# Astrology charts

A private, single-user web app for astrological charts. It is an independent implementation, not affiliated with Mastro Software, and contains none of Mastro's code, texts, artwork or databases.

## Phase 1 (v1.0)
- Natal charts with 18 house systems, tropical or sidereal zodiac, adjustable points, aspects and orbs
- Chart databases, city search, automatic historical time differences, LMT, LAT and manual offsets
- Positions, houses, aspect grid and aspect list; print, PNG and SVG

## Accuracy
`npm test` compares results with 82 orbs printed by Mastro 8.0.2 for three public charts (within 0.01°) and with the independent `astronomy-engine` library.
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
Only `main` deploys, always to production. Previews are disabled in the Vercel project settings, and `ignoreCommand` in `vercel.json` skips any build that is not production. `/api/health` reports whether a deployment works. Database migrations run at the end of each production build.

## Licences
- This project: AGPL-3.0-or-later (required by Swiss Ephemeris)
- Swiss Ephemeris, code and `ephe/` data files: (c) Astrodienst AG, used under the AGPL
- City data: GeoNames, CC BY 4.0
- Symbols: outlines from Noto Sans Symbols, SIL Open Font License 1.1
