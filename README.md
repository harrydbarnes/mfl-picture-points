# Picture Points

An independent fan-made companion for the 2026–27 Vulture Movies Fantasy League. Search for an official team or mini-league, or choose your eight films manually. Your selection stays in your browser.

## How scores work

Vulture's public leaderboard contains team totals and eight-film line-ups, but does not publish a machine-readable per-film scoring history. The updater finds the leaderboard URL on Vulture's official hub, builds a system of equations from line-ups with exactly eight unambiguous comma-separated titles, and solves it for each film's contribution. It checks that the system has full column rank, every inferred value is an integer, and every usable team total is reproduced exactly before publishing. Films that cannot be resolved are omitted, rather than invented. Scores are reconstructed, not official individual film breakdowns. A score mismatch can happen between snapshots: the official team total is then shown alongside the tracked total.

The tracker checks every six hours. The activity feed records film-total changes from the first successful observation onwards. The leaderboard does not specify the reasons for a change, so the tracker does not guess whether it came from awards or box office. Separately, a small set of explicitly attributed Vulture recap items provides known reasons. It is not a complete historical ledger. Some film titles contain commas and cannot be parsed unambiguously from the leaderboard; select those manually if available, otherwise they will be unavailable. Team name and mini-league search uses the official public leaderboard in the browser. Team search is unavailable if the official source is down. This project does not access email or require an account.

Critical points are awarded on 4 January 2027 and Letterboxd points on 1 March 2027, subject to Vulture's rules. Check the [official MFL hub](https://www.vulture.com/movies-league/) for exact rules, official totals and dates. The tracker is not affiliated with Vulture.

## Run and maintain

Serve this directory with `python -m http.server 8000`. `python scripts/update.py` refreshes data; it requires numpy and scipy. The scheduled GitHub Actions workflow validates the maths, commits the snapshot and deploys to GitHub Pages. If source shape or score assumptions fail, the job fails without replacing the last valid snapshot. Historical point changes cannot be reconstructed before the first snapshot. External editorial items are curated in `app.js` and are not an automatic comprehensive news feed. Do not republish private team information; the leaderboard is public and served directly from Vulture.
