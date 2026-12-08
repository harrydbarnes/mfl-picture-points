/* Reconcile observed candidate allocations without guessing ambiguous results. */
function reconcileScore(film,total,baseline,boxoffice,critics,leaderboardDate,futureEvents=[]) {
 if(!Number.isFinite(total))return null;
 const norm=x=>x.normalize('NFKD').toLocaleLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
 const find=obj=>{const m=Object.entries(obj||{}).filter(([n])=>norm(n)===norm(film));return m.length===1?m[0][1]:null};
 const base=find(baseline?.films),box=find(boxoffice?.films),events=(critics||[]).filter(e=>norm(e.film)===norm(film)),cc=events.reduce((n,e)=>n+e.points,0);
 const boardTime=Date.parse(leaderboardDate);const eligible=day=>!day||!Number.isFinite(boardTime)||Date.parse(day)<=boardTime;
 const additions=[];if(cc&&eligible(events[0]?.date))additions.push({id:'critics-choice-nomination',points:cc,kind:'awards'});
 for(const e of futureEvents){if(!eligible(e.date))continue;const points=(e.results||[]).filter(r=>norm(r.film)===norm(film)).reduce((n,r)=>n+r.points,0);if(points)additions.push({id:e.id,points,kind:e.type==='critical'?'critical':e.type==='audience'?'audience':'awards'})}
 let starts=base?[{box:base.boxOffice,awards:base.awards,source:'baseline'},...(box&&eligible(box.asOf)?[{box:box.score,awards:base.awards,source:'boxoffice'}]:[]),...(base.boxOfficeAlternatives||[]).filter(x=>Number.isFinite(x.score)&&x.asOf&&eligible(x.asOf)).map(x=>({box:x.score,awards:base.awards,source:'estimate',evidence:x}))]:[];
 if(!base&&new Date(leaderboardDate)<new Date('2027-01-04T00:00:00Z'))starts=[{box:0,awards:0,source:'zero'}];
 const goals=starts.map(x=>total-x.box-x.awards);
 // Store at most two distinct paths per sum: two are enough to show ambiguity.
 // Discard sums that cannot reach a candidate target even with remaining events.
 let sums=new Map([[0,[[]]]]);
 additions.forEach((event,index)=>{const rest=additions.slice(index+1);const min=rest.reduce((n,e)=>n+Math.min(0,e.points),0),max=rest.reduce((n,e)=>n+Math.max(0,e.points),0);const next=new Map();const keep=(sum,path)=>{if(!goals.some(g=>g>=sum+min&&g<=sum+max))return;const arr=next.get(sum)||[];if(arr.length<2)arr.push(path);next.set(sum,arr)};for(const [sum,paths] of sums)for(const path of paths){keep(sum,path);keep(sum+event.points,[...path,event])}sums=next});
 const candidates=[];for(const start of starts){const goal=total-start.box-start.awards;for(const path of sums.get(goal)||[]){const ids=path.map(x=>x.id),sum=k=>path.filter(x=>x.kind===k).reduce((n,x)=>n+x.points,0);candidates.push({box:start.box,awards:start.awards+sum('awards'),criticPerformance:sum('critical'),audience:sum('audience'),critics:ids.includes('critics-choice-nomination')?cc:0,included:ids,boxSource:start.source,boxEvidence:start.evidence||null})}}
 const unique=[...new Map(candidates.map(c=>[`${c.box}/${c.awards}/${c.criticPerformance}/${c.audience}/${c.included.join(',')}`,c])).values()];
 return {baseline:base||null,boxObservation:box||null,critics:events,official:total,reconciled:unique.length===1?unique[0]:null,ambiguous:unique.length>1};
}
if(typeof module!=='undefined')module.exports={reconcileScore};
