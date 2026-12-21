# Contributing to RentIT

## Local Setup

1. **Frontend:** Serve `Frontend/` with any static server (e.g. `python -m http.server 5500 --directory Frontend`).
2. **Backend:** Copy `.env.example` to `Backend/.env`, install dependencies with `pip install -r Backend/requirements.txt`, and run `python Backend/manage.py runserver`.
3. **Tests:** Run `npm test` and `npm run check:js` before opening a pull request.

## Branch & PR Workflow

- Create a focused feature branch from `main` (e.g. `feat/checkout-flow` or `fix/filter-state`).
- Keep commits small, descriptive, and scoped to one change.
- Open a pull request against `main` so CI checks run and teammates can review.
