# Picture Points contributor guide

Help returning players answer three questions quickly on mobile. What is my official total? Where am I in my league? Which films changed my score?

## Architecture and score integrity

- GitHub Pages serves static HTML, CSS and deferred browser scripts. Check index.html for script order and version suffixes. app.js handles team selection and rendering. dashboard.js owns loading, caching, league lookups and history. Keep British English and the existing editorial styling.
- Follow .github/workflows/update.yml for the current Python dependencies, test list and build order. refresh_sources.py runs source adapters. update.py discovers Vulture's player JSON and derives film scores using sparse least squares. Preserve the rank, integer and residual checks. Official team scores take precedence if film reconstruction is incomplete.
- build_ledger.py collects scoring evidence. Keep observed team changes, attributed events and Mystic Ball estimates distinct. Never add reported awards to an official total. Missing ratings evidence is unknown. Check coverage as well as source_health.json.
- mystic_ball.py generates estimates from inputs and current scores. Check for double counting of banked gross, awards and reception. Keep forecast history separate from official score history.
- scripts/dashboard.py creates version.json and league buckets during the build. Run it before local preview with python -m http.server 8000. Keep generated buckets out of commits. Use the full compressed directory only for search or fallback.

## Investigating stale scores

1. Compare Vulture's actual team rows with the deployed league and the sum of the eight film scores. The HTML date can lag the player JSON. Never hard-code a team's points.
2. Compare the source check time, latest score change, latest Actions run and latest successful Pages deployment. should_commit.py suppresses timestamp-only updates. A green run can leave the published check time unchanged.
3. Check monitor.yml and the update job's save step. A recovery request also depends on GitHub scheduling. Verify the separate scheduler is deployed before relying on it. Keep credentials in service secrets.
4. Verify a returning user's saved team, a fresh search, a league comparison and a manual refresh against the deployed site. Test a slow or failed optional feed, stale cache, ties and narrow screens. Confirm the share date and official/projected mode. Verify notification configuration before claiming delivery.

## Review priorities, 23 December 2026

- Distinguish last published and last checked. Track the age of the last successful upstream fetch independently of score changes. Alert on gaps and verify recovery after a missed run.
- Render official standings as soon as scores and league data arrive. Defer history, recap and forecasts. Prefer one compact ledger for breakdowns and feed. Check parity with existing fallback logic before removing source files.
- Keep the total, league gap and recent changes together. Move diagnostics into expandable detail. Make the difference between unknown points and zero explicit.
- Use small changes with regression checks. Verify the save and deploy jobs separately, including concurrent changes to main.
