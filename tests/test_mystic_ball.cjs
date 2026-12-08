'use strict';
const assert = require('assert');
const MysticBall = require('../mysticball.js');

const predictions = {
  lastUpdated: '2026-12-08T22:00:00+00:00',
  films: {
    'Film A': {
      currentOfficialPoints: 100,
      projectedRemainingBoxOffice: 20,
      projectedRemainingAwards: 60,
      projectedRemainingReception: 20,
      projectedRemainingPoints: 100,
      projectedFinalPoints: 200,
      floor: 180,
      projected: 200,
      ceiling: 220,
      metacriticBanked: false,
      letterboxdBanked: false,
      awardsGroup: 'oscars-bp',
      releaseWindow: null,
    },
    'Film B': {
      currentOfficialPoints: 50,
      projectedRemainingBoxOffice: 0,
      projectedRemainingAwards: 80,
      projectedRemainingReception: 20,
      projectedRemainingPoints: 100,
      projectedFinalPoints: 150,
      floor: 130,
      projected: 150,
      ceiling: 170,
      metacriticBanked: false,
      letterboxdBanked: false,
      awardsGroup: 'oscars-bp',
      releaseWindow: null,
    },
    'Film C': {
      currentOfficialPoints: 200,
      projectedRemainingBoxOffice: 100,
      projectedRemainingAwards: 0,
      projectedRemainingReception: 0,
      projectedRemainingPoints: 100,
      projectedFinalPoints: 300,
      floor: 270,
      projected: 300,
      ceiling: 330,
      metacriticBanked: true,
      letterboxdBanked: true,
      awardsGroup: null,
      releaseWindow: 'dec-holiday',
    },
    'Michael ': {
      currentOfficialPoints: 60,
      projectedRemainingBoxOffice: 0,
      projectedRemainingAwards: 0,
      projectedRemainingReception: 0,
      projectedRemainingPoints: 0,
      projectedFinalPoints: 60,
      floor: 60,
      projected: 60,
      ceiling: 60,
      metacriticBanked: true,
      letterboxdBanked: true,
      awardsGroup: null,
      releaseWindow: null,
    },
  },
};

const scores = {
  'Film A': 100,
  'Film B': 50,
  'Film C': 200,
  'Michael ': 60,
};

// 1. Uncorrelated RSS check: Film A (width 20) + Film C (width 30) -> sqrt(400 + 900) = 36
const uncorr = MysticBall.projectTeam(['Film A', 'Film C'], scores, predictions);
assert.strictEqual(uncorr.officialTotal, 300);
assert.strictEqual(uncorr.remainingTotal, 200);
assert.strictEqual(uncorr.projectedFinal, 500);
assert.strictEqual(uncorr.downSpread, 36);
assert.strictEqual(uncorr.upSpread, 36);
assert.strictEqual(uncorr.floor, 464);
assert.strictEqual(uncorr.ceiling, 536);

// 2. Shared uncertainty check: Film A + Film B share 'oscars-bp' (rho=0.15) -> wider than pure RSS (28), tighter than linear sum (40)
const corr = MysticBall.projectTeam(['Film A', 'Film B'], scores, predictions);
assert(corr.downSpread > 28 && corr.downSpread < 40, `Expected correlated spread between 28 and 40, got ${corr.downSpread}`);

// 3. Trailing-whitespace title & zero-remaining convergence
const bankedTeam = MysticBall.projectTeam(['Michael '], scores, predictions);
assert.strictEqual(bankedTeam.officialTotal, 60);
assert.strictEqual(bankedTeam.projectedFinal, 60);
assert.strictEqual(bankedTeam.floor, 60);
assert.strictEqual(bankedTeam.ceiling, 60);

// 4. Mini-league rank movement
const peers = [
  { displayName: 'Early Leader', leagueName: 'test', ranking: 1, score: 200, movies: 'Film C' },
  { displayName: 'Late Surger', leagueName: 'test', ranking: 2, score: 150, movies: 'Film A, Film B' },
];
const ranked = MysticBall.rankMiniLeague(peers, scores, predictions, (r) => r.movies.split(', '));
assert.strictEqual(ranked[0].peer.displayName, 'Late Surger');
assert.strictEqual(ranked[0].projectedRank, 1);
assert.strictEqual(ranked[0].officialRank, 2);
assert.strictEqual(ranked[0].rankDelta, 1);
assert.strictEqual(ranked[1].peer.displayName, 'Early Leader');
assert.strictEqual(ranked[1].rankDelta, -1);

console.log('Mystic Ball client RSS team aggregation, shared correlation, convergence, and mini-league ranking passed.');
