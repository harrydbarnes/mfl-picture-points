'use strict';
/* Client-side Mystic Ball aggregation: RSS team uncertainty with shared exposure correlation. */
(function (root) {
  function normFilm(name) {
    return String(name || '')
      .normalize('NFKD')
      .toLocaleLowerCase()
      .replace(/\p{M}/gu, '')
      .replace(/[^\p{L}\p{N}]/gu, '');
  }

  function indexPredictions(predictions) {
    const films = predictions?.films || {};
    const byNorm = new Map();
    for (const [title, entry] of Object.entries(films)) {
      byNorm.set(normFilm(title), entry);
    }
    return { films, byNorm };
  }

  function getFilmPrediction(film, predictions, index) {
    if (!predictions || !predictions.films) return null;
    if (Object.prototype.hasOwnProperty.call(predictions.films, film)) {
      return predictions.films[film];
    }
    if (index && index.byNorm) {
      return index.byNorm.get(normFilm(film)) || null;
    }
    const target = normFilm(film);
    for (const [title, entry] of Object.entries(predictions.films)) {
      if (normFilm(title) === target) return entry;
    }
    return null;
  }

  function pairCorrelation(a, b) {
    if (!a || !b) return 0;
    let rho = 0;
    if (a.awardsGroup && b.awardsGroup && a.awardsGroup === b.awardsGroup) {
      rho += 0.15;
    }
    if (a.releaseWindow && b.releaseWindow && a.releaseWindow === b.releaseWindow) {
      rho += 0.10;
    }
    return Math.min(0.25, rho);
  }

  function projectTeam(films, scores, predictions, index) {
    const list = Array.isArray(films) ? films : [];
    let officialTotal = 0;
    let remainingBoxOffice = 0;
    let remainingAwards = 0;
    let remainingReception = 0;
    let remainingTotal = 0;
    let minPossibleRemaining = 0;
    let unknownCount = 0;
    let unverifiedBoxCount = 0;

    const items = list.map((film) => {
      const pred = getFilmPrediction(film, predictions, index);
      const liveOfficial = scores && scores[film] !== undefined ? Number(scores[film]) : undefined;
      const official = Number.isFinite(liveOfficial)
        ? liveOfficial
        : pred
          ? Number(pred.currentOfficialPoints || 0)
          : 0;

      if (!Number.isFinite(liveOfficial) && !pred) {
        unknownCount += 1;
      }

      if (!pred) {
        officialTotal += official;
        return {
          film,
          official,
          remainingBoxOffice: 0,
          remainingAwards: 0,
          remainingReception: 0,
          remaining: 0,
          projected: official,
          floor: official,
          ceiling: official,
          downWidth: 0,
          upWidth: 0,
          pred: null,
        };
      }

      const remBox = Number(pred.projectedRemainingBoxOffice || 0);
      const remAwards = Number(pred.projectedRemainingAwards || 0);
      const remRec = Number(pred.projectedRemainingReception || 0);
      const rem = Number(pred.projectedRemainingPoints || 0);
      const proj = official + rem;
      const downWidth = Math.max(0, Number(pred.projected || 0) - Number(pred.floor || 0));
      const upWidth = Math.max(0, Number(pred.ceiling || 0) - Number(pred.projected || 0));
      const minFilmRem = (pred.metacriticBanked ? 0 : -10) + (pred.letterboxdBanked ? 0 : -10);

      if (pred.boxOfficeStatus === 'unverified') {
        unverifiedBoxCount += 1;
      }

      officialTotal += official;
      remainingBoxOffice += remBox;
      remainingAwards += remAwards;
      remainingReception += remRec;
      remainingTotal += rem;
      minPossibleRemaining += minFilmRem;

      return {
        film,
        official,
        remainingBoxOffice: remBox,
        remainingAwards: remAwards,
        remainingReception: remRec,
        remaining: rem,
        projected: proj,
        floor: Math.max(official + minFilmRem, proj - downWidth),
        ceiling: proj + upWidth,
        downWidth,
        upWidth,
        pred,
      };
    });

    let downVariance = 0;
    let upVariance = 0;
    for (let i = 0; i < items.length; i += 1) {
      const di = items[i].downWidth;
      const ui = items[i].upWidth;
      downVariance += di * di;
      upVariance += ui * ui;
      for (let j = i + 1; j < items.length; j += 1) {
        const rho = pairCorrelation(items[i].pred, items[j].pred);
        if (rho > 0) {
          downVariance += 2 * rho * di * items[j].downWidth;
          upVariance += 2 * rho * ui * items[j].upWidth;
        }
      }
    }

    const downSpread = Math.round(Math.sqrt(Math.max(0, downVariance)));
    const upSpread = Math.round(Math.sqrt(Math.max(0, upVariance)));
    const projectedFinal = officialTotal + remainingTotal;
    const floor = officialTotal + Math.max(minPossibleRemaining, remainingTotal - downSpread);
    const ceiling = officialTotal + remainingTotal + upSpread;

    return {
      officialTotal,
      remainingBoxOffice,
      remainingAwards,
      remainingReception,
      remainingTotal,
      projectedFinal,
      floor,
      ceiling,
      downSpread,
      upSpread,
      unknownCount,
      unverifiedBoxCount,
      items,
    };
  }

  function rankMiniLeague(peers, scores, predictions, teamFilmsFn) {
    const index = indexPredictions(predictions);
    const officialSorted = [...peers].sort((a, b) => b.score - a.score || a.ranking - b.ranking);
    const officialRankByTeam = new Map();
    let previousRank=0;officialSorted.forEach((peer,i) => {
      if(!i||peer.score!==officialSorted[i-1].score)previousRank=i+1;const rank=previousRank;
      officialRankByTeam.set(peer, rank);
    });

    const enriched = peers.map((peer) => {
      const films = teamFilmsFn(peer);
      const proj = projectTeam(films, scores, predictions, index);
      // Use official peer.score as current official baseline when valid so snapshot diffs don't distort rank delta
      const currentOfficial = Number.isFinite(Number(peer.score)) ? Number(peer.score) : proj.officialTotal;
      const projectedFinal = currentOfficial + proj.remainingTotal;
      const floor = currentOfficial + Math.max(
        proj.items.reduce((acc, it) => acc + (it.pred ? ((it.pred.metacriticBanked ? 0 : -10) + (it.pred.letterboxdBanked ? 0 : -10)) : 0), 0),
        proj.remainingTotal - proj.downSpread,
      );
      const ceiling = currentOfficial + proj.remainingTotal + proj.upSpread;
      return {
        peer,
        officialRank: officialRankByTeam.get(peer) || 1,
        currentOfficial,
        remaining: proj.remainingTotal,
        projectedFinal,
        floor,
        ceiling,
        projection: proj,
      };
    });

    enriched.sort((a, b) => b.projectedFinal - a.projectedFinal || b.currentOfficial - a.currentOfficial || a.peer.ranking - b.peer.ranking);

    let position=0;return enriched.map((entry,i) => {
      if(!i||entry.projectedFinal!==enriched[i-1].projectedFinal)position=i+1;const projectedRank=position;
      const rankDelta = entry.officialRank - projectedRank; // positive = moved up
      return {
        ...entry,
        projectedRank,
        rankDelta,
      };
    });
  }

  const api = {
    normFilm,
    indexPredictions,
    getFilmPrediction,
    pairCorrelation,
    projectTeam,
    rankMiniLeague,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.MysticBall = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
