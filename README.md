# Picture Points

An independent companion for the 2026–27 Vulture Movies Fantasy League. Search for an official team or mini-league, or choose your films manually. Tap a film to see known scoring events, and compare line-ups in your mini-league, and explore all film totals and known awards details. Your selection is stored on your device.

## Data and scoring

Vulture's public leaderboard contains team totals and line-ups, but not a complete machine-readable per-film scoring ledger. The refresh job reads the leaderboard URL from Vulture's hub and solves the system of team scores to estimate individual film totals. It checks the system is full rank, all results are integers and every usable team score is reproduced exactly before writing. A film that cannot be identified unambiguously is omitted, rather than guessed. A user's official team total is available separately if a snapshot does not reconcile. Team and league data come from the same snapshot.

A film's detail view shows the reconstructed total, a curated subset of past scoring events reported by Vulture, and Critics Choice nominations parsed from the Critics Choice Association's announcement. These nominations show expected points under Vulture's published rules. They are **not** added to the official totals, because the leaderboard does not reveal whether it has already counted each event. The awards list and the activity feed are not a complete history or a complete live news service. Score changes are recorded only from the first tracker snapshot, and the leaderboard does not identify their causes. The site does not yet provide a complete box-office, awards, critic and audience ledger. Metacritic points are scheduled for 4 January 2027, and Letterboxd points for 1 March 2027. Source availability and corrections can affect results.

The workflow checks source data every 30 minutes. The official leaderboard changes on Vulture's schedule, so checks do not make its scores live. GitHub Actions scheduled jobs can run late. Critics Choice data is refreshed from a fixed official announcement; new award bodies and seasons need their own source adapters. A failed nominations refresh retains the last valid nomination data, and a failed score reconstruction retains the last valid deployed snapshot. Selecting films manually cannot change an official entry. Some film names containing commas cannot be parsed from the leaderboard reliably.

## Run and maintain

Serve the repository with `python -m http.server 8000`. Run `python scripts/update.py` to refresh scores, which requires numpy and scipy. `python scripts/critics.py` refreshes Critics Choice nominees using the standard library. GitHub Actions checks both, commits updated data and deploys GitHub Pages. The compressed public team snapshot requires a browser that supports `DecompressionStream`. This project is unofficial and is not affiliated with Vulture.
