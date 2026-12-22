const assert = require('assert');
const Recap = require('../recap.js');

const history = [
  { date: 'December 4, 2026', time: '2026-12-04T23:49:51Z', scores: { A: 10, B: 20, C: 30, D: 5 } },
  { date: 'December 7, 2026', time: '2026-12-08T23:01:57Z', scores: { A: 40, B: 20, C: 35, D: 15 } },
  { date: 'December 15, 2026', time: '2026-12-15T23:25:12Z', scores: { A: 40, B: 20, C: 35, D: 15 } }, // duplicate scores, newer label
  { date: 'December 7, 2026', time: '2026-12-16T11:40:29Z', scores: { A: 40, B: 20, C: 35, D: 15 } }, // stale rollback
];
const current = { A: 55, B: 60, C: 40, D: 20 };
const snaps = Recap.compactSnapshots(history, current, 'December 21, 2026', '2026-12-21T19:00:00Z');
assert.equal(snaps.length, 3, 'duplicate/rollback snapshots should collapse');
assert.equal(snaps[1].date, 'December 15, 2026', 'label date advances forward only');

const peers = [
  { displayName: 'Team B', leagueName: 'L', score: 60, films: ['B'] },
  { displayName: 'Team A', leagueName: 'L', score: 55, films: ['A'] },
  { displayName: 'Team C', leagueName: 'L', score: 40, films: ['C'] },
  { displayName: 'Team D', leagueName: 'L', score: 20, films: ['D'] },
];
const teamFilms = (p) => p.films;
const recap = Recap.weeklyRecapData(peers, snaps, peers[0], teamFilms, 'L', 'https://example.com/?league=L');
assert.equal(recap.hasHistory, true);
assert.equal(recap.fromDate, '4 Dec');
assert.equal(recap.teams[0].name, 'Team B');
assert.equal(recap.teams[0].rank, 1);
assert.equal(recap.teams[0].prevRank, 2);
assert.equal(recap.teams[0].rankDelta, 1);
assert.equal(recap.teams[0].scoreDelta, 40);
assert.equal(recap.teams[0].mine, true);

// Pick display teams when user is outside top 10.
const bigTeams = Array.from({ length: 14 }, (_, i) => ({
  rank: i + 1, name: `T${i + 1}`, score: 100 - i, mine: i === 12,
}));
const picked = Recap.pickDisplayTeams(bigTeams, 10);
assert.equal(picked.rows.length, 10);
assert.equal(picked.includesMineOutside, true);
assert(picked.rows.some((r) => r.mine));
assert.equal(picked.omittedCount, 4);

const series = Recap.seasonSeriesData(peers, snaps, peers[0], teamFilms, 'L', 'https://example.com/?league=L', 10);
assert.equal(series.dates.length, 3);
assert.equal(series.teams.length, 4);
assert.equal(series.teams.find((t) => t.mine).color, Recap.SERIES_COLORS[0]);
assert.equal(new Set(series.teams.map((t) => t.color)).size, 4, 'each rival should get a distinct color');
assert.deepStrictEqual(series.teams.find((t) => t.mine).ranks, [2, 3, 1]);
assert(series.milestones.some((m) => m.label === 'Globes Noms'));

// Verify zero-dependency GIF encoder outputs valid GIF89a header + trailer.
const frame1 = new Uint8Array(16 * 12 * 4);
const frame2 = new Uint8Array(16 * 12 * 4);
for (let i = 0; i < 16 * 12; i++) {
  frame1[i * 4] = 247; frame1[i * 4 + 1] = 246; frame1[i * 4 + 2] = 237; frame1[i * 4 + 3] = 255;
  frame2[i * 4] = 40; frame2[i * 4 + 1] = 78; frame2[i * 4 + 2] = 60; frame2[i * 4 + 3] = 255;
}
const gif = Recap.encodeGif(16, 12, [frame1, frame2], [20, 40]);
assert.equal(String.fromCharCode(...gif.slice(0, 6)), 'GIF89a');
assert.equal(gif[gif.length - 1], 0x3b);
assert(gif.length > 800);

// Verify timeframe switcher, topRiser/topScorer callouts, and tooltip snapshot hit-testing.
const recapLast = Recap.weeklyRecapData(peers, snaps, peers[0], teamFilms, 'L', 'https://example.com/?league=L', { timeframe: 'last' });
assert.equal(recapLast.badgeLabel, 'LATEST UPDATE');
assert.equal(recapLast.fromDate, '15 Dec');
assert.equal(recapLast.topRiser.name, 'Team B');
assert.equal(recapLast.topRiser.rankDelta, 2);
assert.equal(recapLast.topScorer.name, 'Team B');
assert.equal(recapLast.topScorer.scoreDelta, 40);

const recapSeason = Recap.weeklyRecapData(peers, snaps, peers[0], teamFilms, 'L', 'https://example.com/?league=L', { timeframe: 'season' });
assert.equal(recapSeason.badgeLabel, 'SEASON RECAP');
assert.equal(recapSeason.fromDate, '4 Dec');

assert.equal(Recap.nearestSnapshotIndex(series, 60, 1080, true), 0);
assert.equal(Recap.nearestSnapshotIndex(series, 900, 1080, true), 2);

console.log('Recap snapshots, deltas, timeframes, callouts, series colors, milestones and GIF89a encoder passed.');
