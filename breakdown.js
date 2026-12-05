/* Reconciliation deliberately keeps separately observed and official totals apart. */
function reconcileScore(film, total, baseline, boxoffice, critics, leaderboardDate) {
  if (!Number.isFinite(total)) return null;
  const norm = x => x.normalize('NFKD').toLocaleLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
  const find = (obj) => { const matches=Object.entries(obj||{}).filter(([name])=>norm(name)===norm(film)); return matches.length===1?matches[0][1]:null; };
  const base = find(baseline?.films), box = find(boxoffice?.films);
  const events = (critics || []).filter(e => norm(e.film) === norm(film));
  const cc = events.reduce((n, event) => n + event.points, 0);
  const candidates = [];
  if (base) {
    for (const b of [{score:base.boxOffice,source:'baseline'}, ...(box?[{score:box.score,source:'boxoffice'}]:[])]) {
      for (const included of [0, ...(cc?[cc]:[])]) {
        const awards=base.awards+included;
        if (b.score+awards===total) candidates.push({box:b.score,awards,critics:included,boxSource:b.source});
      }
    }
  } else if (total>=0 && cc===total && new Date(leaderboardDate) < new Date('2027-01-04T00:00:00Z')) {
    // All eligible pre-January components are non-negative, so a total of zero
    // before these nominations can be inferred when CC alone equals the total.
    candidates.push({box:0,awards:cc,critics:cc,boxSource:'zero'});
  }
  const unique = [...new Map(candidates.map(c=>[`${c.box}/${c.awards}/${c.critics}`,c])).values()];
  return {baseline:base || null, boxObservation:box || null, critics:events, official:total,
          reconciled:unique.length===1 ? unique[0] : null, ambiguous:unique.length>1};
}
if (typeof module !== 'undefined') module.exports = {reconcileScore};
