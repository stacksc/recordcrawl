# RecordCrawl

Find vinyl record fairs, record shows and music-collector swap meets near you. Search by ZIP, radius, state and date, on a map.
A branch of Collect & Crawl (https://collectandcrawl.cloud). Built from CardCrawl's code.

Read-only: no accounts, no submissions. Listings are confirmed on the organizer's own page (`data/source/seed_shows.yaml`);
add a batch with `python data/merge_seed.py batch.yaml --write`. Research notes live in CardCrawl's `docs/recordcrawl-research.md`.

Dev: `python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt`, `.venv/bin/python data/build_db.py`,
`cd web && npm install && npm run build`, then `.venv/bin/uvicorn api.main:app`. Tests: `.venv/bin/python -m pytest`.
Deploy: `fly deploy -a recordcrawl --ha=false`.
