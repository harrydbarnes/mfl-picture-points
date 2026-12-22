'use strict';
// Weekly mini-league recap cards, season line/bump graphs, and browser-native GIF/MP4 export.
(function (root) {
  const BRAND = {
    cream: '#f7f6ed',
    paper: '#ffffff',
    ink: '#1b2520',
    green: '#284e3c',
    sage: '#69956a',
    lime: '#eaf2e2',
    limeStrong: '#d9edb0',
    muted: '#667169',
    subtle: '#8a958b',
    line: '#dbe0d7',
    upBg: '#e2f0dd',
    upInk: '#285a2c',
    downBg: '#f7e4df',
    downInk: '#8b3a26',
    flatBg: '#edf0eb',
    flatInk: '#6c766d',
  };

  const SERIES_COLORS = [
    '#284e3c', // reserved for user's team when present
    '#4a6b82',
    '#9c5648',
    '#8c6d46',
    '#7a648f',
    '#5a8764',
    '#b08a3b',
    '#5d736e',
    '#8a7970',
    '#6e8c9e',
  ];

  const MILESTONES = [
    { date: '2026-12-04', label: 'Critics Choice' },
    { date: '2026-12-07', label: 'Globes Noms' },
    { date: '2026-12-15', label: 'Oscar Shortlists' },
    { date: '2027-01-03', label: 'CC Wins' },
    { date: '2027-01-04', label: 'Metacritic' },
    { date: '2027-01-10', label: 'Globes Wins' },
    { date: '2027-01-21', label: 'Oscar Noms' },
    { date: '2027-02-21', label: 'BAFTA Wins' },
    { date: '2027-03-01', label: 'Letterboxd' },
    { date: '2027-03-14', label: 'Oscars' },
  ];

  function parseDate(value) {
    if (!value) return null;
    if (value instanceof Date && Number.isFinite(value.getTime())) return value;
    const s = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const d = new Date(s + 'T12:00:00Z');
      return Number.isFinite(d.getTime()) ? d : null;
    }
    const d = new Date(s);
    return Number.isFinite(d.getTime()) ? d : null;
  }

  function shortDate(value, withYear = false) {
    const d = parseDate(value);
    if (!d) return String(value || '');
    const opts = { day: 'numeric', month: 'short', timeZone: 'UTC' };
    if (withYear) opts.year = 'numeric';
    return d.toLocaleDateString('en-GB', opts);
  }

  function isoDay(value) {
    const d = parseDate(value);
    return d ? d.toISOString().slice(0, 10) : '';
  }

  function sumScores(names, scoreMap) {
    if (!names || !names.length || !scoreMap) return null;
    let sum = 0;
    for (const name of names) {
      const val = scoreMap[name];
      if (!Number.isFinite(val)) return null;
      sum += val;
    }
    return sum;
  }

  function sameScoreMap(a, b) {
    if (!a || !b) return false;
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    for (const k of ka) {
      if (a[k] !== b[k]) return false;
    }
    return true;
  }

  function rankByScore(items, key) {
    const sorted = [...items].sort((a, b) => b[key] - a[key]);
    const ranks = new Map();
    for (let i = 0; i < sorted.length; i++) {
      const r = i > 0 && sorted[i][key] === sorted[i - 1][key] ? ranks.get(sorted[i - 1]) : i + 1;
      ranks.set(sorted[i], r);
    }
    return ranks;
  }

  function compactSnapshots(historyRows, currentScores, currentDate, currentTime) {
    const list = [];
    for (const row of historyRows || []) {
      if (!row || !row.scores || !Object.keys(row.scores).length) continue;
      const entry = {
        date: row.date || row.time || '',
        time: row.time || row.date || '',
        scores: row.scores,
      };
      if (list.length && sameScoreMap(list[list.length - 1].scores, entry.scores)) {
        const prevD = parseDate(list[list.length - 1].date);
        const curD = parseDate(entry.date);
        if (curD && (!prevD || curD > prevD)) list[list.length - 1].date = entry.date;
        continue;
      }
      list.push(entry);
    }
    if (currentScores && Object.keys(currentScores).length) {
      const liveDate = currentDate || currentTime || new Date().toISOString();
      if (!list.length || !sameScoreMap(list[list.length - 1].scores, currentScores)) {
        list.push({ date: liveDate, time: currentTime || liveDate, scores: currentScores });
      } else {
        const prevD = parseDate(list[list.length - 1].date);
        const curD = parseDate(liveDate);
        if (curD && (!prevD || curD > prevD)) list[list.length - 1].date = liveDate;
      }
    }
    return list;
  }

  function pickDisplayTeams(teams, limit = 10) {
    if (teams.length <= limit) return { rows: teams.slice(), omittedCount: 0, includesMineOutside: false };
    const top = teams.slice(0, limit);
    if (top.some((t) => t.mine)) return { rows: top, omittedCount: teams.length - limit, includesMineOutside: false };
    const mine = teams.find((t) => t.mine);
    if (!mine) return { rows: top, omittedCount: teams.length - limit, includesMineOutside: false };
    const trimmed = teams.slice(0, Math.max(1, limit - 1));
    trimmed.push(mine);
    return { rows: trimmed, omittedCount: teams.length - trimmed.length, includesMineOutside: true };
  }

  function weeklyRecapData(peers, snapshots, myTeam, teamFilms, leagueName, url, optsOrNow) {
    const opts = typeof optsOrNow === 'object' && optsOrNow !== null ? optsOrNow : { nowMs: optsOrNow };
    const timeframe = opts.timeframe === 'last' || opts.timeframe === 'season' ? opts.timeframe : 'week';
    const now = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const list = snapshots || [];
    const latest = list.length ? list[list.length - 1] : null;
    const latestMs = latest ? (parseDate(latest.date || latest.time)?.getTime() ?? now) : now;
    let prior = null;
    if (list.length > 1) {
      if (timeframe === 'season') {
        prior = list[0];
      } else if (timeframe === 'last') {
        prior = list[list.length - 2];
      } else {
        const targetMs = latestMs - 7 * 86400000;
        const older = list.filter((s) => {
          const ms = parseDate(s.date || s.time)?.getTime();
          return Number.isFinite(ms) && ms <= targetMs;
        });
        prior = older.length ? older[older.length - 1] : list[0];
      }
      if (prior === latest) prior = list[list.length - 2];
    }

    const baseRows = peers.map((peer) => {
      const films = teamFilms(peer);
      const score = Number.isFinite(peer.score) ? peer.score : (sumScores(films, latest?.scores) ?? 0);
      const prevScore = prior ? sumScores(films, prior.scores) : null;
      return {
        peer,
        name: peer.displayName || 'Unnamed team',
        score,
        prevScore: Number.isFinite(prevScore) ? prevScore : null,
        scoreDelta: Number.isFinite(prevScore) ? score - prevScore : null,
        mine: myTeam ? (peer === myTeam || (peer.displayName === myTeam.displayName && (peer.leagueName || '') === (myTeam.leagueName || ''))) : false,
      };
    });

    const curRanks = rankByScore(baseRows, 'score');
    const canRankPrev = prior && baseRows.every((r) => Number.isFinite(r.prevScore));
    const prevRanks = canRankPrev ? rankByScore(baseRows, 'prevScore') : null;

    const teams = baseRows
      .map((r) => {
        const rank = curRanks.get(r);
        const prevRank = prevRanks ? prevRanks.get(r) : null;
        return {
          name: r.name,
          rank,
          prevRank,
          rankDelta: prevRank !== null ? prevRank - rank : null,
          score: r.score,
          prevScore: r.prevScore,
          scoreDelta: r.scoreDelta,
          mine: r.mine,
        };
      })
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

    const risers = teams.filter((t) => Number.isFinite(t.rankDelta) && t.rankDelta > 0)
      .sort((a, b) => b.rankDelta - a.rankDelta || (b.scoreDelta || 0) - (a.scoreDelta || 0));
    const topRiser = risers.length ? { name: risers[0].name, rankDelta: risers[0].rankDelta } : null;

    const scorers = teams.filter((t) => Number.isFinite(t.scoreDelta) && t.scoreDelta > 0)
      .sort((a, b) => b.scoreDelta - a.scoreDelta || a.rank - b.rank);
    const topScorer = scorers.length ? { name: scorers[0].name, scoreDelta: scorers[0].scoreDelta } : null;

    const fromDate = prior ? shortDate(prior.date || prior.time, false) : '';
    const toDate = latest ? shortDate(latest.date || latest.time, true) : shortDate(new Date(now), true);
    const spanDays = prior && latest ? Math.round((parseDate(latest.date || latest.time) - parseDate(prior.date || prior.time)) / 86400000) : 0;
    const dateRange = prior ? `${fromDate} – ${toDate}` : `As of ${toDate}`;
    const hasChanges = teams.some((t) => (t.scoreDelta || 0) !== 0 || (t.rankDelta || 0) !== 0);
    const badgeLabel = !prior
      ? 'STANDINGS'
      : timeframe === 'season'
        ? 'SEASON RECAP'
        : timeframe === 'last'
          ? 'LATEST UPDATE'
          : 'WEEKLY RECAP';

    return {
      name: leagueName,
      url,
      timeframe,
      badgeLabel,
      fromDate,
      toDate,
      fromDay: prior ? isoDay(prior.date || prior.time) : '',
      toDay: latest ? isoDay(latest.date || latest.time) : '',
      spanDays,
      isPartialWeek: !prior || spanDays < 6 || spanDays > 8,
      dateRange,
      hasHistory: !!prior,
      hasChanges,
      topRiser,
      topScorer,
      snapshotCount: list.length,
      teams,
    };
  }

  function seasonSeriesData(peers, snapshots, myTeam, teamFilms, leagueName, url, maxTeams = 10) {
    const list = snapshots || [];
    const basePeers = peers.map((peer) => {
      const films = teamFilms(peer);
      const mine = myTeam ? (peer === myTeam || (peer.displayName === myTeam.displayName && (peer.leagueName || '') === (myTeam.leagueName || ''))) : false;
      const values = list.map((s) => sumScores(films, s.scores));
      const latestScore = Number.isFinite(peer.score) ? peer.score : (values[values.length - 1] ?? 0);
      return { name: peer.displayName || 'Unnamed team', mine, values, latestScore };
    });

    // Compute full-league ranks at every snapshot index so ranks match the real table.
    const rankTables = list.map((_, idx) => {
      const valid = basePeers.filter((p) => Number.isFinite(p.values[idx]));
      const sorted = [...valid].sort((a, b) => b.values[idx] - a.values[idx]);
      const map = new Map();
      for (let i = 0; i < sorted.length; i++) {
        const r = i > 0 && sorted[i].values[idx] === sorted[i - 1].values[idx] ? map.get(sorted[i - 1]) : i + 1;
        map.set(sorted[i], r);
      }
      return map;
    });

    const sortedAll = [...basePeers].sort((a, b) => b.latestScore - a.latestScore || a.name.localeCompare(b.name));
    let selected = sortedAll.slice(0, maxTeams);
    const mineEntry = sortedAll.find((p) => p.mine);
    if (mineEntry && !selected.includes(mineEntry)) {
      selected = [...sortedAll.slice(0, Math.max(1, maxTeams - 1)), mineEntry];
    }

    let colorIdx = 1;
    const teams = selected.map((p) => {
      const color = p.mine ? SERIES_COLORS[0] : SERIES_COLORS[(colorIdx++) % (SERIES_COLORS.length - 1) + 1];
      const ranks = list.map((_, idx) => rankTables[idx].get(p) ?? null);
      return {
        name: p.name,
        mine: p.mine,
        color,
        values: p.values,
        ranks,
        finalScore: p.latestScore,
        finalRank: ranks[ranks.length - 1] ?? null,
      };
    });

    const dates = list.map((s) => isoDay(s.date || s.time));
    const labels = list.map((s) => shortDate(s.date || s.time, false));
    const timestamps = list.map((s) => parseDate(s.date || s.time)?.getTime() ?? 0);
    const minTs = timestamps[0] || 0;
    const maxTs = timestamps[timestamps.length - 1] || 0;
    const milestones = MILESTONES.filter((m) => {
      const ms = parseDate(m.date)?.getTime() ?? -1;
      return minTs < maxTs && ms >= minTs && ms <= maxTs;
    }).map((m) => ({
      ...m,
      pos: (parseDate(m.date).getTime() - minTs) / (maxTs - minTs),
    }));

    return {
      name: leagueName,
      url,
      totalTeams: basePeers.length,
      dates,
      labels,
      timestamps,
      milestones,
      dateRange: list.length > 1
        ? `${shortDate(list[0].date || list[0].time, false)} – ${shortDate(list[list.length - 1].date || list[list.length - 1].time, true)}`
        : list.length === 1 ? `Since ${shortDate(list[0].date || list[0].time, true)}` : '',
      teams,
    };
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function fillRoundRect(ctx, x, y, w, h, r, color) {
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function formatPts(n) {
    return Number(n).toLocaleString('en-GB') + ' pts';
  }

  function formatSigned(n) {
    const num = Number(n);
    if (!Number.isFinite(num) || num === 0) return '—';
    return (num > 0 ? '+' : '') + num.toLocaleString('en-GB');
  }

  function formatMove(delta) {
    if (!Number.isFinite(delta) || delta === 0) return { text: '—', bg: BRAND.flatBg, ink: BRAND.flatInk };
    if (delta > 0) return { text: '▲' + delta, bg: BRAND.upBg, ink: BRAND.upInk };
    return { text: '▼' + Math.abs(delta), bg: BRAND.downBg, ink: BRAND.downInk };
  }

  function trimText(ctx, text, maxW) {
    const str = String(text || '');
    if (typeof ctx.measureText !== 'function') return str;
    if (ctx.measureText(str).width <= maxW) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
      out = out.slice(0, -1);
    }
    return out + '…';
  }

  function drawRecapFrame(ctx, w, h, recap, t = 1) {
    const s = w / 1080;
    const pad = Math.round(56 * s);
    ctx.fillStyle = BRAND.cream;
    ctx.fillRect(0, 0, w, h);

    // Subtle editorial header rule.
    const introAlpha = clamp01(t / 0.16);
    const swapT = easeInOutCubic(clamp01((t - 0.30) / 0.34));
    const badgeAlpha = clamp01((t - 0.48) / 0.18);
    const isAfterPhase = swapT > 0.5;

    ctx.save();
    ctx.globalAlpha = introAlpha;

    ctx.fillStyle = BRAND.green;
    ctx.font = `700 ${Math.round(24 * s)}px "DM Sans", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('✳  PICTURE POINTS', pad, Math.round(62 * s));

    const badgeText = recap.badgeLabel || (recap.hasHistory ? 'WEEKLY RECAP' : 'STANDINGS');
    ctx.font = `700 ${Math.round(18 * s)}px "DM Sans", sans-serif`;
    const bw = typeof ctx.measureText === 'function' ? ctx.measureText(badgeText).width + 28 * s : 170 * s;
    fillRoundRect(ctx, w - pad - bw, Math.round(36 * s), bw, Math.round(36 * s), 18 * s, BRAND.limeStrong);
    ctx.fillStyle = BRAND.green;
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, w - pad - bw / 2, Math.round(60 * s));
    ctx.textAlign = 'left';

    ctx.fillStyle = BRAND.ink;
    ctx.font = `400 ${Math.round(54 * s)}px "DM Serif Display", Georgia, serif`;
    ctx.fillText(trimText(ctx, recap.name || 'Mini-league', w - pad * 2), pad, Math.round(134 * s));

    ctx.fillStyle = BRAND.muted;
    ctx.font = `500 ${Math.round(24 * s)}px "DM Sans", sans-serif`;
    const subLabel = recap.hasHistory
      ? (t >= 0.999 ? recap.dateRange : `${recap.dateRange}  ·  ${isAfterPhase ? 'After' : 'Before: ' + recap.fromDate}`)
      : recap.dateRange;
    ctx.fillText(subLabel, pad, Math.round(176 * s));

    // Thin progress bar when animating (hidden on final static card t === 1).
    ctx.fillStyle = BRAND.line;
    ctx.fillRect(pad, Math.round(202 * s), w - pad * 2, Math.max(1, Math.round(2 * s)));
    if (t < 0.999 && recap.hasHistory) {
      ctx.fillStyle = BRAND.green;
      ctx.fillRect(pad, Math.round(202 * s), (w - pad * 2) * swapT, Math.max(2, Math.round(3 * s)));
    }
    ctx.restore();

    const picked = pickDisplayTeams(recap.teams, 10);
    const rows = picked.rows;
    const mine = recap.teams.find((x) => x.mine);
    const hasSummary = !!(mine && recap.hasHistory);
    const summaryOffset = hasSummary ? Math.round(92 * s) : 0;

    if (hasSummary) {
      ctx.save();
      ctx.globalAlpha = introAlpha;
      fillRoundRect(ctx, pad, Math.round(220 * s), w - pad * 2, Math.round(74 * s), 10 * s, BRAND.green);
      ctx.fillStyle = '#cadac9';
      ctx.font = `700 ${Math.round(16 * s)}px "DM Sans", sans-serif`;
      ctx.fillText('YOUR MOVE', pad + Math.round(24 * s), Math.round(252 * s));
      ctx.fillStyle = BRAND.paper;
      ctx.font = `700 ${Math.round(24 * s)}px "DM Sans", sans-serif`;
      const moveLabel = mine.prevRank !== null && mine.prevRank !== mine.rank
        ? `#${mine.prevRank} → #${mine.rank}`
        : `#${mine.rank}`;
      ctx.fillText(moveLabel, pad + Math.round(24 * s), Math.round(281 * s));
      ctx.textAlign = 'right';
      const curDelta = Math.round((mine.scoreDelta || 0) * swapT);
      const curTotal = Math.round((mine.prevScore ?? mine.score) + ((mine.score - (mine.prevScore ?? mine.score)) * swapT));
      ctx.font = `700 ${Math.round(24 * s)}px "DM Sans", sans-serif`;
      ctx.fillStyle = BRAND.limeStrong;
      ctx.fillText(formatSigned(curDelta) + ' pts', w - pad - Math.round(24 * s), Math.round(253 * s));
      ctx.fillStyle = '#e6eee4';
      ctx.font = `500 ${Math.round(20 * s)}px "DM Sans", sans-serif`;
      ctx.fillText(formatPts(curTotal), w - pad - Math.round(24 * s), Math.round(280 * s));
      ctx.textAlign = 'left';
      ctx.restore();
    }

    const calloutParts = [];
    if (recap.hasHistory && recap.topRiser) calloutParts.push(`Biggest riser: ${recap.topRiser.name} (▲${recap.topRiser.rankDelta})`);
    if (recap.hasHistory && recap.topScorer) calloutParts.push(`Top scorer: ${recap.topScorer.name} (+${Number(recap.topScorer.scoreDelta).toLocaleString('en-GB')} pts)`);
    const calloutText = calloutParts.join('  ·  ');
    const calloutH = calloutText ? Math.round(52 * s) : 0;

    const listTop = Math.round(228 * s) + summaryOffset;
    const footerH = Math.round(92 * s) + calloutH;
    const availH = h - listTop - footerH;
    const rowH = Math.min(Math.round(84 * s), Math.max(Math.round(52 * s), Math.floor(availH / Math.max(rows.length, 1))));
    const maxScore = Math.max(1, ...rows.map((r) => Math.max(r.score || 0, r.prevScore || 0)));

    // Sort indices for "before" positions among displayed rows so rows slide cleanly.
    const beforeOrder = [...rows].sort((a, b) => (a.prevRank ?? a.rank) - (b.prevRank ?? b.rank) || a.name.localeCompare(b.name));
    const beforeSlot = new Map(beforeOrder.map((r, i) => [r, i]));

    // Draw non-mine rows first so highlighted user row floats on top while crossing!
    const drawOrder = rows.map((row, finalIdx) => ({ row, finalIdx })).sort((a, b) => Number(a.row.mine) - Number(b.row.mine));

    for (const { row, finalIdx } of drawOrder) {
      const startIdx = beforeSlot.get(row) ?? finalIdx;
      const interpIdx = recap.hasHistory ? startIdx + (finalIdx - startIdx) * swapT : finalIdx;
      const y = listTop + interpIdx * rowH;
      const prevS = Number.isFinite(row.prevScore) ? row.prevScore : row.score;
      const curScore = Math.round(prevS + (row.score - prevS) * swapT);
      const curDelta = Number.isFinite(row.scoreDelta) ? Math.round(row.scoreDelta * swapT) : null;
      const barFrac = clamp01(curScore / maxScore);
      const barX = pad + Math.round(14 * s);
      const barMaxW = w - pad * 2 - Math.round(28 * s);
      const cardH = Math.round(rowH - 8 * s);

      fillRoundRect(ctx, pad, y + Math.round(2 * s), w - pad * 2, cardH, 8 * s, row.mine ? BRAND.lime : BRAND.paper);
      if (row.mine) {
        ctx.strokeStyle = BRAND.green;
        ctx.lineWidth = Math.max(1, Math.round(2 * s));
        roundRectPath(ctx, pad, y + Math.round(2 * s), w - pad * 2, cardH, 8 * s);
        ctx.stroke();
      } else {
        ctx.strokeStyle = BRAND.line;
        ctx.lineWidth = Math.max(1, Math.round(1 * s));
        roundRectPath(ctx, pad, y + Math.round(2 * s), w - pad * 2, cardH, 8 * s);
        ctx.stroke();
      }

      // Subtle horizontal progress bar along bottom edge of each row.
      const barH = Math.max(3, Math.round(5 * s));
      fillRoundRect(ctx, barX, y + cardH - barH - Math.round(4 * s), Math.max(barH, Math.round(barMaxW * barFrac)), barH, 3 * s, row.mine ? BRAND.green : '#c9d7c5');

      const midY = y + Math.round(cardH * 0.54);
      const displayRank = isAfterPhase || !recap.hasHistory || row.prevRank === null ? row.rank : row.prevRank;
      ctx.fillStyle = row.mine ? BRAND.green : BRAND.ink;
      ctx.font = `700 ${Math.round(26 * s)}px "DM Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(`#${displayRank}`, pad + Math.round(20 * s), midY);

      // Movement pill fades in during/after the swap.
      if (recap.hasHistory) {
        ctx.save();
        ctx.globalAlpha = t >= 0.999 ? 1 : badgeAlpha;
        const mv = formatMove(row.rankDelta);
        const pillW = Math.round(58 * s);
        const pillH = Math.round(28 * s);
        const pillX = pad + Math.round(86 * s);
        fillRoundRect(ctx, pillX, midY - Math.round(21 * s), pillW, pillH, 14 * s, mv.bg);
        ctx.fillStyle = mv.ink;
        ctx.font = `700 ${Math.round(16 * s)}px "DM Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(mv.text, pillX + pillW / 2, midY - Math.round(2 * s));
        ctx.restore();
      }

      const nameX = pad + Math.round((recap.hasHistory ? 160 : 96) * s);
      const rightReserve = Math.round((recap.hasHistory ? 260 : 185) * s);
      const nameMaxW = w - nameX - rightReserve;
      ctx.fillStyle = BRAND.ink;
      ctx.font = `${row.mine ? '700' : '600'} ${Math.round(24 * s)}px "DM Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(trimText(ctx, row.name + (row.mine ? ' · You' : ''), nameMaxW), nameX, midY);

      if (recap.hasHistory && curDelta !== null) {
        ctx.save();
        ctx.globalAlpha = t >= 0.999 ? 1 : Math.max(0.25, badgeAlpha);
        ctx.fillStyle = curDelta > 0 ? BRAND.upInk : curDelta < 0 ? BRAND.downInk : BRAND.subtle;
        ctx.font = `700 ${Math.round(20 * s)}px "DM Sans", sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillText(curDelta === 0 ? '0' : formatSigned(curDelta), w - pad - Math.round(168 * s), midY);
        ctx.restore();
      }

      ctx.fillStyle = BRAND.ink;
      ctx.font = `700 ${Math.round(25 * s)}px "DM Sans", sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(formatPts(curScore), w - pad - Math.round(20 * s), midY);
      ctx.textAlign = 'left';
    }

    // Callout highlight strip (fades in with badges).
    if (calloutText) {
      ctx.save();
      ctx.globalAlpha = t >= 0.999 ? 1 : badgeAlpha;
      const cy = h - Math.round(126 * s);
      fillRoundRect(ctx, pad, cy, w - pad * 2, Math.round(42 * s), 8 * s, BRAND.lime);
      ctx.fillStyle = BRAND.green;
      ctx.font = `700 ${Math.round(18 * s)}px "DM Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(trimText(ctx, calloutText, w - pad * 2 - Math.round(24 * s)), w / 2, cy + Math.round(27 * s));
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // Footer.
    const footY = h - Math.round(52 * s);
    ctx.fillStyle = BRAND.subtle;
    ctx.font = `400 ${Math.round(18 * s)}px "DM Sans", sans-serif`;
    const note = picked.omittedCount > 0
      ? `Showing ${rows.length} of ${recap.teams.length} teams`
      : recap.hasHistory
        ? 'Current line-ups applied to recorded scores'
        : 'More weekly movement unlocks with the next update';
    ctx.fillText(note, pad, footY);
    if (recap.url) {
      ctx.fillText(trimText(ctx, decodeURI(recap.url), w - pad * 2), pad, footY + Math.round(26 * s));
    }
  }

  function resolveLabelPositions(items, minGap, minY, maxY) {
    const sorted = [...items].sort((a, b) => a.y - b.y);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].y - sorted[i - 1].y < minGap) {
        sorted[i].y = sorted[i - 1].y + minGap;
      }
    }
    if (sorted.length && sorted[sorted.length - 1].y > maxY) {
      sorted[sorted.length - 1].y = maxY;
      for (let i = sorted.length - 2; i >= 0; i--) {
        if (sorted[i + 1].y - sorted[i].y < minGap) {
          sorted[i].y = sorted[i + 1].y - minGap;
        }
      }
    }
    if (sorted.length && sorted[0].y < minY) {
      sorted[0].y = minY;
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].y - sorted[i - 1].y < minGap) {
          sorted[i].y = sorted[i - 1].y + minGap;
        }
      }
    }
    return sorted;
  }

  function nearestSnapshotIndex(series, xPx, w, interactive = true) {
    const nPts = series?.dates?.length || 0;
    if (nPts < 2) return -1;
    const s = w / 1080;
    const padL = Math.round((interactive ? 56 : 122) * s);
    const padR = Math.round((interactive ? 174 : 288) * s);
    const chartW = w - padL - padR;
    const minTs = series.timestamps[0];
    const maxTs = series.timestamps[nPts - 1];
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < nPts; i++) {
      const px = maxTs > minTs ? padL + ((series.timestamps[i] - minTs) / (maxTs - minTs)) * chartW : padL + (i / (nPts - 1)) * chartW;
      const dist = Math.abs(px - xPx);
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    return best;
  }

  function drawSeasonChartFrame(ctx, w, h, series, mode = 'points', t = 1, interactive = false, selectedIndex = -1) {
    const s = w / 1080;
    const isRank = mode === 'rank';
    const marginX = Math.round(56 * s);
    const padL = Math.round((interactive ? 56 : 122) * s);
    const padR = Math.round((interactive ? 174 : 262) * s);
    const padT = Math.round((interactive ? 68 : 212) * s);
    const padB = Math.round((interactive ? 54 : 132) * s);
    const chartW = w - padL - padR;
    const chartH = h - padT - padB;

    ctx.fillStyle = interactive ? BRAND.paper : BRAND.cream;
    ctx.fillRect(0, 0, w, h);

    if (!interactive) {
      ctx.fillStyle = BRAND.green;
      ctx.font = `700 ${Math.round(24 * s)}px "DM Sans", sans-serif`;
      ctx.fillText('✳  PICTURE POINTS', marginX, Math.round(58 * s));

      const pillText = isRank ? 'RANK HISTORY' : 'POINTS HISTORY';
      ctx.font = `700 ${Math.round(17 * s)}px "DM Sans", sans-serif`;
      const pw = typeof ctx.measureText === 'function' ? ctx.measureText(pillText).width + 28 * s : 180 * s;
      fillRoundRect(ctx, w - marginX - pw, Math.round(33 * s), pw, Math.round(34 * s), 17 * s, BRAND.limeStrong);
      ctx.fillStyle = BRAND.green;
      ctx.textAlign = 'center';
      ctx.fillText(pillText, w - marginX - pw / 2, Math.round(56 * s));
      ctx.textAlign = 'left';

      ctx.fillStyle = BRAND.ink;
      ctx.font = `400 ${Math.round(48 * s)}px "DM Serif Display", Georgia, serif`;
      ctx.fillText(trimText(ctx, series.name || 'Mini-league', w - marginX * 2), marginX, Math.round(118 * s));

      ctx.fillStyle = BRAND.muted;
      ctx.font = `500 ${Math.round(22 * s)}px "DM Sans", sans-serif`;
      ctx.fillText(`${series.dateRange}  ·  ${isRank ? 'League placement over time (#1 top)' : 'Cumulative points over time'}`, marginX, Math.round(154 * s));
    } else {
      ctx.fillStyle = BRAND.muted;
      ctx.font = `600 ${Math.round(22 * s)}px "DM Sans", sans-serif`;
      ctx.fillText(isRank ? 'Placement (#1 top)' : 'Total points', Math.round(16 * s), Math.round(28 * s));
    }

    const nPts = series.dates.length;
    if (nPts < 2 || !series.teams.length) {
      ctx.fillStyle = BRAND.muted;
      ctx.font = `500 ${Math.round(24 * s)}px "DM Sans", sans-serif`;
      ctx.fillText('At least two snapshots are needed for a line graph.', padL, padT + chartH / 2);
      return;
    }

    // Wrap the entire chart + Y ticks + direct end labels in one crisp white card.
    if (!interactive) {
      const cardY = padT - Math.round(34 * s);
      const cardH = chartH + Math.round(80 * s);
      fillRoundRect(ctx, marginX, cardY, w - marginX * 2, cardH, 12 * s, BRAND.paper);
      ctx.strokeStyle = BRAND.line;
      ctx.lineWidth = Math.max(1, Math.round(1 * s));
      roundRectPath(ctx, marginX, cardY, w - marginX * 2, cardH, 12 * s);
      ctx.stroke();
    }

    // Determine Y domain and clean round ticks.
    let yMin, yMax, tickValues = [];
    if (isRank) {
      const allRanks = series.teams.flatMap((team) => team.ranks).filter(Number.isFinite);
      yMin = 1;
      yMax = Math.max(2, ...allRanks);
      if (yMax <= 10) {
        for (let r = 1; r <= yMax; r++) tickValues.push(r);
      } else {
        const step = Math.max(1, Math.ceil((yMax - 1) / 5));
        for (let r = 1; r < yMax; r += step) tickValues.push(r);
        tickValues.push(yMax);
      }
    } else {
      const allVals = series.teams.flatMap((team) => team.values).filter(Number.isFinite);
      const lo = Math.min(...allVals);
      const hi = Math.max(...allVals);
      const rawRange = Math.max(100, hi - lo);
      const roughStep = rawRange / 4;
      const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
      const frac = roughStep / mag;
      const niceStep = (frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10) * mag;
      yMin = Math.max(0, Math.floor((lo - rawRange * 0.08) / niceStep) * niceStep);
      yMax = Math.ceil((hi + rawRange * 0.08) / niceStep) * niceStep;
      for (let v = yMin; v <= yMax + 0.001; v += niceStep) tickValues.push(Math.round(v));
    }

    const xAt = (i) => {
      if (nPts <= 1) return padL;
      const minTs = series.timestamps[0];
      const maxTs = series.timestamps[nPts - 1];
      if (maxTs > minTs) {
        return padL + ((series.timestamps[i] - minTs) / (maxTs - minTs)) * chartW;
      }
      return padL + (i / (nPts - 1)) * chartW;
    };
    const yAt = (v) => {
      const frac = (v - yMin) / (yMax - yMin);
      return isRank ? padT + frac * chartH : padT + chartH - frac * chartH;
    };

    // Horizontal gridlines & Y ticks.
    ctx.textAlign = 'right';
    ctx.font = `500 ${Math.round((interactive ? 19 : 17) * s)}px "DM Sans", sans-serif`;
    for (const val of tickValues) {
      const gy = yAt(val);
      ctx.strokeStyle = '#edf0eb';
      ctx.lineWidth = Math.max(1, Math.round(1 * s));
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + chartW, gy);
      ctx.stroke();
      ctx.fillStyle = BRAND.subtle;
      ctx.fillText(isRank ? `#${val}` : Number(val).toLocaleString('en-GB'), padL - Math.round(12 * s), gy + Math.round(6 * s));
    }
    ctx.textAlign = 'left';

    // Subtle vertical milestone lines with non-overlapping labels.
    if (series.milestones?.length) {
      ctx.save();
      let lastLabelRight = -Infinity;
      for (const m of series.milestones) {
        const mx = padL + m.pos * chartW;
        ctx.setLineDash([Math.round(4 * s), Math.round(4 * s)]);
        ctx.strokeStyle = '#d3dfd0';
        ctx.lineWidth = Math.max(1, Math.round(1.5 * s));
        ctx.beginPath();
        ctx.moveTo(mx, padT);
        ctx.lineTo(mx, padT + chartH);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = `600 ${Math.round((interactive ? 14 : 13) * s)}px "DM Sans", sans-serif`;
        const lw = typeof ctx.measureText === 'function' ? ctx.measureText(m.label).width : 70 * s;
        const alignX = Math.max(padL, Math.min(padL + chartW - lw, mx - lw / 2));
        if (alignX > lastLabelRight + Math.round(8 * s)) {
          ctx.fillStyle = BRAND.sage;
          ctx.fillText(m.label, alignX, padT - Math.round((interactive ? 10 : 12) * s));
          lastLabelRight = alignX + lw;
        }
      }
      ctx.restore();
    }

    // X-axis snapshot labels.
    const labelStep = Math.max(1, Math.ceil(nPts / (interactive ? 4 : 6)));
    ctx.fillStyle = BRAND.subtle;
    ctx.font = `500 ${Math.round((interactive ? 19 : 17) * s)}px "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    for (let i = 0; i < nPts; i++) {
      if (i !== 0 && i !== nPts - 1 && i % labelStep !== 0) continue;
      ctx.fillText(series.labels[i], xAt(i), padT + chartH + Math.round(28 * s));
    }
    ctx.textAlign = 'left';

    // Interactive hover/tap guide line.
    if (selectedIndex >= 0 && selectedIndex < nPts) {
      const sx = xAt(selectedIndex);
      ctx.save();
      ctx.strokeStyle = BRAND.green;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = Math.max(1.5, Math.round(2 * s));
      ctx.beginPath();
      ctx.moveTo(sx, padT);
      ctx.lineTo(sx, padT + chartH);
      ctx.stroke();
      ctx.restore();
    }

    // Reveal progress left-to-right.
    const reveal = easeOutCubic(clamp01(t));
    const maxX = padL + reveal * chartW;

    const orderedTeams = [...series.teams].sort((a, b) => Number(a.mine) - Number(b.mine));
    const endLabels = [];

    for (const team of orderedTeams) {
      const dataArr = isRank ? team.ranks : team.values;
      const pts = [];
      for (let i = 0; i < nPts; i++) {
        if (Number.isFinite(dataArr[i])) pts.push({ x: xAt(i), y: yAt(dataArr[i]), v: dataArr[i] });
      }
      if (!pts.length) continue;

      const visible = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.x <= maxX) {
          visible.push(p);
        } else if (visible.length) {
          const prev = visible[visible.length - 1];
          const span = p.x - prev.x;
          const f = span > 0 ? clamp01((maxX - prev.x) / span) : 0;
          visible.push({ x: maxX, y: prev.y + (p.y - prev.y) * f, v: prev.v + (p.v - prev.v) * f });
          break;
        }
      }
      if (!visible.length) continue;

      const strokeW = Math.max(2, Math.round((team.mine ? (interactive ? 5.5 : 5) : (interactive ? 3 : 2.6)) * s));
      if (team.mine) {
        ctx.strokeStyle = BRAND.paper;
        ctx.lineWidth = strokeW + Math.round(4 * s);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        visible.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }

      ctx.strokeStyle = team.color;
      ctx.lineWidth = strokeW;
      ctx.globalAlpha = team.mine ? 1 : 0.78;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      visible.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      const dotR = Math.max(2.5, Math.round((team.mine ? 6 : 4) * s));
      ctx.fillStyle = team.color;
      for (const p of visible) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const last = visible[visible.length - 1];
      endLabels.push({
        team,
        y: last.y,
        x: last.x,
        val: isRank ? `#${Math.round(last.v)}` : Number(Math.round(last.v)).toLocaleString('en-GB'),
      });
    }

    // Collision-resolved direct end labels on the right edge.
    const labelAlpha = t >= 0.99 ? 1 : clamp01((t - 0.15) / 0.25);
    const minGap = Math.round((interactive ? 28 : 26) * s);
    const resolved = resolveLabelPositions(endLabels, minGap, padT + Math.round(8 * s), padT + chartH - Math.round(4 * s));
    const maxLabelW = interactive ? padR - Math.round(20 * s) : (w - marginX - Math.round(20 * s)) - (padL + chartW + Math.round(14 * s));
    ctx.save();
    ctx.globalAlpha = labelAlpha;
    for (const item of resolved) {
      const lx = padL + chartW + Math.round(14 * s);
      ctx.fillStyle = item.team.mine ? BRAND.green : item.team.color;
      ctx.font = `${item.team.mine ? '700' : '600'} ${Math.round((interactive ? 20 : 17) * s)}px "DM Sans", sans-serif`;
      const suffix = interactive ? '' : ` · ${item.val}`;
      const suffixW = suffix && typeof ctx.measureText === 'function' ? ctx.measureText(suffix).width : 0;
      const labelTxt = trimText(ctx, item.team.name, Math.max(40 * s, maxLabelW - suffixW)) + suffix;
      ctx.fillText(labelTxt, lx, item.y + Math.round(6 * s));
    }
    ctx.restore();

    if (!interactive) {
      ctx.fillStyle = BRAND.subtle;
      ctx.font = `400 ${Math.round(17 * s)}px "DM Sans", sans-serif`;
      ctx.fillText(`Showing top ${series.teams.length} of ${series.totalTeams} teams · Current line-ups applied to recorded scores`, marginX, h - Math.round(48 * s));
      if (series.url) {
        ctx.fillText(trimText(ctx, decodeURI(series.url), w - marginX * 2), marginX, h - Math.round(22 * s));
      }
    }
  }

  // ---- Zero-dependency client-side GIF89a encoder with brand-aware 256-color palette ----
  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
  }

  function buildGifPalette() {
    const palette = [];
    const seen = new Set();
    const push = (r, g, b) => {
      const key = (r << 16) | (g << 8) | b;
      if (seen.has(key) || palette.length >= 256) return;
      seen.add(key);
      palette.push([r, g, b]);
    };
    const anchors = [
      BRAND.cream, BRAND.paper, BRAND.ink, BRAND.green, BRAND.sage,
      BRAND.lime, BRAND.limeStrong, BRAND.muted, BRAND.subtle, BRAND.line,
      BRAND.upBg, BRAND.upInk, BRAND.downBg, BRAND.downInk, BRAND.flatBg, BRAND.flatInk,
      '#cadac9', '#c9d7c5', '#edf0eb', '#d3dfd0', '#e6eee4',
      ...SERIES_COLORS,
    ].map(hexToRgb);

    for (const c of anchors) push(c[0], c[1], c[2]);

    // Smooth anti-aliasing ramps from ink/green/key colors into cream & white.
    const bases = [BRAND.cream, BRAND.paper, BRAND.lime].map(hexToRgb);
    const fgs = [BRAND.ink, BRAND.green, BRAND.muted, BRAND.subtle, ...SERIES_COLORS.slice(1, 6)].map(hexToRgb);
    for (const bg of bases) {
      for (const fg of fgs) {
        for (const frac of [0.2, 0.4, 0.6, 0.8]) {
          push(
            Math.round(bg[0] + (fg[0] - bg[0]) * frac),
            Math.round(bg[1] + (fg[1] - bg[1]) * frac),
            Math.round(bg[2] + (fg[2] - bg[2]) * frac)
          );
        }
      }
    }
    // Fill remaining slots with a neutral 3-3-2 safety grid.
    const stepsR = [0, 51, 102, 153, 204, 255];
    for (let r = 0; r < 6 && palette.length < 256; r++) {
      for (let g = 0; g < 6 && palette.length < 256; g++) {
        for (let b = 0; b < 4 && palette.length < 256; b++) {
          push(stepsR[r], stepsR[g], Math.round(b * 85));
        }
      }
    }
    while (palette.length < 256) palette.push([247, 246, 237]);
    return palette;
  }

  function lzwEncode(indices, minCodeSize) {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    const dict = new Map();
    const out = [];
    let curByte = 0;
    let bitPos = 0;

    const writeBits = (code, size) => {
      curByte |= code << bitPos;
      bitPos += size;
      while (bitPos >= 8) {
        out.push(curByte & 0xff);
        curByte >>= 8;
        bitPos -= 8;
      }
    };

    const reset = () => {
      dict.clear();
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
    };

    writeBits(clearCode, codeSize);
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const existing = dict.get(key);
      if (existing !== undefined) {
        prefix = existing;
      } else {
        writeBits(prefix, codeSize);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
        } else {
          writeBits(clearCode, codeSize);
          reset();
        }
        prefix = k;
      }
    }
    writeBits(prefix, codeSize);
    writeBits(eoiCode, codeSize);
    if (bitPos > 0) out.push(curByte & 0xff);
    return out;
  }

  function encodeGif(width, height, rgbaFrames, delaysCs) {
    const palette = buildGifPalette();
    const nearestCache = new Map();
    const nearest = (r, g, b) => {
      const qr = r >> 3;
      const qg = g >> 3;
      const qb = b >> 3;
      const key = (qr << 10) | (qg << 5) | qb;
      const hit = nearestCache.get(key);
      if (hit !== undefined) return hit;
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < 256; i++) {
        const p = palette[i];
        const dr = r - p[0];
        const dg = g - p[1];
        const db = b - p[2];
        const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
        if (d < bestDist) {
          bestDist = d;
          best = i;
          if (d === 0) break;
        }
      }
      nearestCache.set(key, best);
      return best;
    };

    const bytes = [];
    const writeStr = (s) => { for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i)); };
    const writeU16 = (v) => { bytes.push(v & 0xff, (v >> 8) & 0xff); };

    // Header + Logical Screen Descriptor (Global Color Table 256 entries, 8 bits).
    writeStr('GIF89a');
    writeU16(width);
    writeU16(height);
    bytes.push(0xf7, 0, 0); // GCT flag + 7+1 bits
    for (const [r, g, b] of palette) bytes.push(r, g, b);

    // Netscape 2.0 loop forever extension.
    bytes.push(0x21, 0xff, 0x0b);
    writeStr('NETSCAPE2.0');
    bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

    const nPx = width * height;
    for (let f = 0; f < rgbaFrames.length; f++) {
      const rgba = rgbaFrames[f];
      const delay = Array.isArray(delaysCs) ? delaysCs[f] : delaysCs;
      const indices = new Uint8Array(nPx);
      for (let i = 0; i < nPx; i++) {
        const o = i * 4;
        indices[i] = nearest(rgba[o], rgba[o + 1], rgba[o + 2]);
      }
      // Graphic Control Extension.
      bytes.push(0x21, 0xf9, 0x04, 0x00);
      writeU16(Math.max(2, Math.round(delay)));
      bytes.push(0x00, 0x00);
      // Image Descriptor.
      bytes.push(0x2c);
      writeU16(0); writeU16(0);
      writeU16(width); writeU16(height);
      bytes.push(0x00);
      // LZW compressed pixel stream in <=255-byte sub-blocks.
      const minCodeSize = 8;
      bytes.push(minCodeSize);
      const lzw = lzwEncode(indices, minCodeSize);
      for (let i = 0; i < lzw.length; i += 255) {
        const chunkLen = Math.min(255, lzw.length - i);
        bytes.push(chunkLen);
        for (let j = 0; j < chunkLen; j++) bytes.push(lzw[i + j]);
      }
      bytes.push(0x00);
    }
    bytes.push(0x3b); // Trailer
    return new Uint8Array(bytes);
  }

  function renderAnimatedGif(width, height, drawFn, frameTimes, delaysCs) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Canvas unavailable');
    const frames = [];
    for (const t of frameTimes) {
      drawFn(ctx, width, height, t);
      frames.push(ctx.getImageData(0, 0, width, height).data);
    }
    const gifBytes = encodeGif(width, height, frames, delaysCs);
    return new Blob([gifBytes], { type: 'image/gif' });
  }

  function pickVideoMime() {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null;
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
    ];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return null;
  }

  function recordCanvasMp4(width, height, drawFn, durationMs) {
    const chosen = pickVideoMime();
    if (!chosen) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof canvas.captureStream !== 'function') { resolve(null); return; }
        const stream = canvas.captureStream(30);
        const rec = new MediaRecorder(stream, { mimeType: chosen.mime, videoBitsPerSecond: 2500000 });
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onerror = () => resolve(null);
        rec.onstop = () => {
          stream.getTracks().forEach((tr) => tr.stop());
          if (!chunks.length) { resolve(null); return; }
          resolve({ blob: new Blob(chunks, { type: chosen.mime.split(';')[0] }), ext: chosen.ext, format: 'MP4' });
        };
        const start = performance.now();
        drawFn(ctx, width, height, 0);
        rec.start();
        function step(now) {
          const t = clamp01((now - start) / durationMs);
          drawFn(ctx, width, height, t);
          if (t < 1) {
            requestAnimationFrame(step);
          } else {
            setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, 120);
          }
        }
        requestAnimationFrame(step);
      } catch {
        resolve(null);
      }
    });
  }

  async function renderRecapClip(recap) {
    const draw = (ctx, w, h, t) => drawRecapFrame(ctx, w, h, recap, t);
    // Prefer MP4 for crisp 30fps WhatsApp/iMessage inline playback; fall back to universal GIF.
    const mp4 = await recordCanvasMp4(1080, 1280, draw, 5200);
    if (mp4) return mp4;
    const times = [];
    const delays = [];
    // Intro fade & before hold, smooth swap (16 frames), crisp final hold.
    times.push(0.08, 0.24);
    delays.push(28, 70);
    for (let i = 0; i <= 16; i++) {
      times.push(0.30 + (0.34 * i) / 16);
      delays.push(i === 16 ? 180 : 6);
    }
    const blob = renderAnimatedGif(720, 854, draw, times, delays);
    return { blob, ext: 'gif', format: 'GIF' };
  }

  async function renderSeasonClip(series, mode = 'points') {
    const draw = (ctx, w, h, t) => drawSeasonChartFrame(ctx, w, h, series, mode, t, false);
    const mp4 = await recordCanvasMp4(1080, 760, draw, 4600);
    if (mp4) return mp4;
    const times = [];
    const delays = [];
    for (let i = 0; i <= 20; i++) {
      times.push(i / 20);
      delays.push(i === 20 ? 220 : 8);
    }
    const blob = renderAnimatedGif(720, 506, draw, times, delays);
    return { blob, ext: 'gif', format: 'GIF' };
  }

  const api = {
    BRAND,
    SERIES_COLORS,
    MILESTONES,
    compactSnapshots,
    weeklyRecapData,
    seasonSeriesData,
    pickDisplayTeams,
    drawRecapFrame,
    drawSeasonChartFrame,
    nearestSnapshotIndex,
    encodeGif,
    renderRecapClip,
    renderSeasonClip,
  };
  root.PictureRecap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
