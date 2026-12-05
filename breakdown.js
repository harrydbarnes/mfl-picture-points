/* Reconciles candidate allocations; never assumes ambiguous results are official. */
function reconcileScore(film,total,baseline,boxoffice,critics,leaderboardDate,futureEvents=[]) {
 if(!Number.isFinite(total))return null;
 const norm=x=>x.normalize('NFKD').toLocaleLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
 const find=obj=>{const m=Object.entries(obj||{}).filter(([n])=>norm(n)===norm(film));return m.length===1?m[0][1]:null};
 const base=find(baseline?.films),box=find(boxoffice?.films),events=(critics||[]).filter(e=>norm(e.film)===norm(film)),cc=events.reduce((n,e)=>n+e.points,0);
 const additions=[];if(cc)additions.push({id:'critics-choice-nomination',points:cc});
 for(const e of futureEvents){const points=(e.results||[]).filter(r=>norm(r.film)===norm(film)).reduce((n,r)=>n+r.points,0);if(points)additions.push({id:e.id,points})}
 // Prevent exponential work and do not guess if too many events must be considered.
 const combinations=additions.length<=12?Array.from({length:2**additions.length},(_,mask)=>{let points=0,ids=[];additions.forEach((e,i)=>{if(mask&(1<<i)){points+=e.points;ids.push(e.id)}});return {points,ids}}):[];
 let starts=base?[{box:base.boxOffice,awards:base.awards,source:'baseline'},...(box?[{box:box.score,awards:base.awards,source:'boxoffice'}]:[])]:[];
 if(!base&&new Date(leaderboardDate)<new Date('2027-01-04T00:00:00Z'))starts=[{box:0,awards:0,source:'zero'}];
 const candidates=[];for(const start of starts)for(const combo of combinations)if(start.box+start.awards+combo.points===total)candidates.push({box:start.box,awards:start.awards+combo.points,critics:combo.ids.includes('critics-choice-nomination')?cc:0,included:combo.ids,boxSource:start.source});
 const unique=[...new Map(candidates.map(c=>[`${c.box}/${c.awards}/${c.included.join(',')}`,c])).values()];
 return {baseline:base||null,boxObservation:box||null,critics:events,official:total,reconciled:unique.length===1?unique[0]:null,ambiguous:unique.length>1};
}
if(typeof module!=='undefined')module.exports={reconcileScore};
