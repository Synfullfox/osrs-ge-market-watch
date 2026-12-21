# OSRS GE Market Watch

A public, read-only static website for viewing two shared OSRS Grand Exchange strategy watchlists:

- Bulk commodity investments intended for longer holds.
- Consumables and materials screened for active flipping.

All visitors see the same watchlists and market calculations. The public build does not store personal GE orders, individual budgets, player names, or account information.

## Market data

The site reads the OSRS Wiki Real-Time Prices API:

- `/mapping` for item names and GE buy limits
- `/latest` for the latest recorded instant-buy/instant-sell observations
- `/1h` and `/5m` for aggregate prices and volumes
- `/timeseries` for seven-day historical averages on demand

The API data is recorded trade information, not a live resting-order book. Estimated margins and two-way volume proxies are not guaranteed fills. The scanner is a screening aid; confirm market conditions and research catalysts before trading.

## Deploy free with GitHub Pages

1. Create a **new public repository** named `osrs-ge-market-watch` in your GitHub account. Do not use a private or unrelated repository.
2. Upload `index.html` and `README.md` to the repository root (the top level).
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main` and folder `/(root)`, then Save.
6. After GitHub finishes publishing, the site will appear at:
   `https://<your-github-username>.github.io/osrs-ge-market-watch/`

GitHub Pages is available for public repositories on GitHub Free. It is static hosting; no paid app plan, backend, user accounts or per-person dashboards are required.
