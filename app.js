'use strict';
const $=s=>document.querySelector(s),el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
const state={data:null,rows:[],team:null,films:[],filter:'all',critics:[],openFilm:null,shown:10,compared:null,editing:false,statsShown:20,statsFilm:null,baseline:null,boxoffice:null,future:[],futureErrors:[],ledger:null,feedOpen:new Set(),mystic:null,mysticIndex:null,leagueMode:'official',compareMode:'official',methodologyOpen:false};const key='picturepoints-2026-27';
const recap='https://www.vulture.com/article/awards-race-update-gothams-independent-spirit.html';
const news=[
 ...[['Queen at Sea',90],['Your Mother Your Mother Your Mother',85],['Atonement',30],['Union County',15],['In Waves',10],['Bedford Park',25],['Late Fame',15]].map(([film,points])=>({date:'2026-12-02',film,title:'Independent Spirit nominations',description:`Vulture reported ${points} points from the nominations.`,points,url:recap})),
 ...[['The Invite','Best Feature and Supporting Performance',50],['Possible Love','Screenplay and International Feature',30],['Queen at Sea','Supporting Performance',25],['Wild Horse Nine','Lead Performance',25],['The Debut','Lead Performance',25],['La Bola Negra','Tribute and Audience awards',30],...['Ink','Being Heumann','Elsinore','Michael','Obsession'].map(f=>[f,'Tribute award',15])].map(([film,award,points])=>({date:'2026-11-30',film,title:'Gotham Awards',description:`${award}, worth ${points} points under Vulture’s rules.`,points,url:recap})),
 ...[['You Can See Everything','Best Film',20],['Possible Love','Actress and Screenplay',20],['The Only Living Pickpocket in New York','Best Actor',10],['Tony','Supporting Actor',10],['Paper Tiger','Director',10],['Coyote vs. ACME','Animated Feature',10],['Once Upon a Time in Harlem','Documentary',10],['All of a Sudden','International Film',10],['Blue Heron','First Film',10]].map(([film,award,points])=>({date:'2026-12-01',film,title:'New York Film Critics Circle',description:`${award}, worth ${points} points under Vulture’s rules.`,points,url:recap}))
];
function save(){try{localStorage.setItem(key,JSON.stringify({team:state.team,films:state.films,league:$('#leagueInput').value}));document.dispatchEvent(new Event('picturepoints:filmschanged'))}catch{}}
function sameFilm(a,b){const norm=x=>x.normalize('NFKD').toLocaleLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');return norm(a)===norm(b)}
function date(d){if(!d)return 'Unknown';let v=new Date(d);return Number.isNaN(+v)?d:v.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}
function timestamp(d){const n=new Date(d);return Number.isNaN(+n)?'unknown':n.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}
function teamFilms(r){const s=String(r?.movies||'');if(!s)return [];const out=[];let cur='',q=false;for(let i=0;i<s.length;i++){const ch=s[i];if(ch==='"'){if(q&&s[i+1]==='"'){cur+='"';i++}else q=!q}else if(ch===','&&!q){out.push(cur.trim());cur=''}else cur+=ch}if(cur.trim()||s.endsWith(','))out.push(cur.trim());return out.filter(Boolean)}
function sameTeam(a,b){return !!a&&!!b&&a.displayName===b.displayName&&(a.leagueName||'')===(b.leagueName||'')&&(!a.movies||!b.movies||a.movies===b.movies)}
function addSource(container,url,label='Source'){const a=el('a','',label+' ↗');a.href=url;a.target='_blank';a.rel='noreferrer';container.append(a)}
function teamSummary(r){return {displayName:r.displayName,leagueName:r.leagueName,ranking:r.ranking,score:r.score,movies:r.movies}}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const motionEase='cubic-bezier(.22,1,.36,1)';
function openDetail(film){
 state.openFilm=state.openFilm===film?null:film;
 document.querySelectorAll('#films .film').forEach((row,i)=>{
  const name=state.films[i],open=name===state.openFilm;
  const b=row.querySelector('.film-toggle');
  if(b.getAttribute('aria-expanded')===String(open))return;
  b.setAttribute('aria-expanded',String(open));
  const pts=row.querySelector('.film-points');
  pts.textContent=pts.textContent.replace(/[+−]$/,open?'−':'+');
  const prior=row.querySelector('.film-detail');
  const detail=prior||filmDetail(name);
  if(!prior)row.append(detail);
  // Include the flex gap and panel spacing so removal cannot shift the next film.
  const frame=()=>{
   const {paddingTop,paddingBottom,marginTop,marginBottom,opacity}=getComputedStyle(detail);
   return {height:detail.getBoundingClientRect().height+'px',paddingTop,paddingBottom,marginTop,marginBottom,opacity};
  };
  const current=prior&&frame();
  for(const animation of detail.getAnimations()){
   animation.onfinish=null;
   animation.cancel();
  }
  detail.style.overflow='';
  if(reducedMotion.matches){if(!open)detail.remove();return}
  const closed={height:'0px',paddingTop:'0px',paddingBottom:'0px',marginBottom:'0px',
   marginTop:'-'+(parseFloat(getComputedStyle(row).rowGap)||0)+'px',opacity:0};
  const target=open?frame():closed;
  detail.style.overflow='hidden';
  const animation=detail.animate([current||closed,target],{
   duration:open?200:210,easing:open?motionEase:'ease-in-out',fill:'both'
  });
  animation.onfinish=()=>{
   if(!open)detail.remove();
   detail.style.overflow='';
   animation.cancel();
  };
 });
}
let lastScore=null;
function displayScore(value){
 const target=$('#total');
 const identity=JSON.stringify([state.team?.displayName,state.team?.leagueName,state.films]);
 const previous=lastScore;
 lastScore={identity,value};
 const number=document.createTextNode(value===null?'—':value.toLocaleString('en-GB'));
 target.replaceChildren(number,el('small','',value===null?'':'pts'));
 if(reducedMotion.matches||previous?.identity!==identity||!Number.isFinite(previous.value)||!Number.isFinite(value)||previous.value===value||!target.offsetWidth||state.cached)return;
 const start=performance.now();
 function tick(time){
  if(!number.isConnected)return;
  const t=Math.max(0,Math.min(1,(time-start)/450));
  number.data=Math.round(value+(previous.value-value)*(1-t)**3).toLocaleString('en-GB');
  if(t<1)requestAnimationFrame(tick);
 }
 tick(start);
}
function fmtSigned(n){const v=Number(n)||0;return `${v>0?'+':''}${v.toLocaleString('en-GB')}`}
function fmtPts(n){return `${Number(n||0).toLocaleString('en-GB')} pts`}
function sourceTierLabel(tier){return tier==='researched'?'Researched':tier==='baseline'?'Baseline':'Low data'}
function confidenceLabel(c){return c==='high'?'High confidence':c==='medium'?'Medium confidence':'Low confidence'}
function filmPred(film){return state.mystic&&typeof MysticBall!=='undefined'?MysticBall.getFilmPrediction(film,state.mystic,state.mysticIndex):null}
function mysticMethodologyNote(){
 const details=el('details','mystic-methodology');
 details.open=!!state.methodologyOpen;
 details.addEventListener('toggle',()=>{state.methodologyOpen=details.open});
 details.append(el('summary','','How the Mystic Ball works'));
 const updated=state.mystic?.lastUpdated?timestamp(state.mystic.lastUpdated):'Unavailable';
 details.append(el('p','help',`Last updated: ${updated}. Projections run through the 2027 Academy Awards (14 March 2027) and stay separate from official MFL totals.`));
 const list=el('ul','mystic-method-list');
 list.append(
  el('li','','Box office: 1 pt per $1m domestic for films opening on or after 2 October 2026, plus remaining $25m–$200m milestone bonuses (+130 pts max) and projected No. 1 weekends (+20 pts each). Already-banked grosses, milestones and No. 1s from Box Office Mojo are subtracted so nothing is counted twice.'),
  el('li','','Awards: Tier upside ceilings (Major contender +220 to +320, Blockbuster + Best Picture +250 to +350, Animated/International +80 to +110, Craft/Tech +25 to +55, Non-contender 0 to +10) weighted per film and decayed across actual ceremony dates (Dec 15%, Globes 15%, BAFTA & Guilds 30%, Oscars 40%), with momentum adjustments for standout precursors.'),
  el('li','','Reception: Projected Metacritic (4 January 2027) and Letterboxd (1 March 2027) brackets (-10 to +100 pts each), automatically cleared once each scoring date is banked.'),
  el('li','','Estimated ranges: Film uncertainty (±10% high, ±18% medium, ±28% low) applies only to remaining points, never already-banked points. Team ranges combine film spreads using root-sum-of-squares with shared awards/box-office correlation. These are estimated plausible ranges, not guarantees.')
 );
 details.append(list);
 return details;
}
 function fmtCliff(w){
  const src=w.source==='Metacritic'?'MC':'LB';
  const sign=w.delta>0?'+':'';
  return `${src} ${w.current} (${sign}${w.delta} at ${w.boundary})`;
 }
 function buildRangeBar(banked,projFinal,floor,ceiling,scaleMax){
  const max=Math.max(scaleMax||ceiling||projFinal||1,1);
  const wrap=el('div','range-bar');
  const track=el('div','range-track');
  const bkPct=Math.max(0,Math.min(100,(banked/max)*100));
  const pjPct=Math.max(bkPct,Math.min(100,(projFinal/max)*100));
  const bankedEl=el('span','range-banked');bankedEl.style.width=`${bkPct}%`;
  const remEl=el('span','range-rem');remEl.style.left=`${bkPct}%`;remEl.style.width=`${Math.max(0,pjPct-bkPct)}%`;
  const whisker=el('span','range-whisker');
  const leftPct=Math.max(0,Math.min(100,(floor/max)*100));
  const rightPct=Math.max(leftPct,Math.min(100,(ceiling/max)*100));
  whisker.style.left=`${leftPct}%`;whisker.style.width=`${Math.max(1.5,rightPct-leftPct)}%`;
  const dot=el('span','range-dot');dot.style.left=`${Math.max(0,Math.min(100,(projFinal/max)*100))}%`;
  track.append(remEl,bankedEl,whisker,dot);
  wrap.append(track);
  return wrap;
 }
 function renderMysticLineup(){
 const box=$('#mysticLineup');box.replaceChildren();
 if(!state.films.length||!state.mystic||typeof MysticBall==='undefined'){box.hidden=true;return}
 const proj=MysticBall.projectTeam(state.films,state.data?.scores||{},state.mystic,state.mysticIndex);
 box.hidden=false;
 const card=el('div','mystic-card');
 const top=el('div','mystic-card-head');
 const left=el('div');
 left.append(el('span','mystic-kicker','✦ MYSTIC BALL PROJECTION'),el('div','mystic-total',`${proj.projectedFinal.toLocaleString('en-GB')} `));
 left.lastChild.append(el('small','','pts projected final'));
 const right=el('div','mystic-range-box');
 right.append(el('strong','',`${fmtSigned(proj.remainingTotal)} pts remaining`),el('span','',`Estimated plausible range: ${proj.floor.toLocaleString('en-GB')}–${proj.ceiling.toLocaleString('en-GB')} pts`));
 top.append(left,right);
 card.append(top);
 const teamBar=buildRangeBar(proj.officialTotal,proj.projectedFinal,proj.floor,proj.ceiling,proj.ceiling);
 teamBar.classList.add('range-bar-team');
 const legend=el('div','range-legend');
 legend.append(el('span','',`Banked ${proj.officialTotal.toLocaleString('en-GB')}`),el('span','',`Est. range ${proj.floor.toLocaleString('en-GB')}–${proj.ceiling.toLocaleString('en-GB')}`));
 teamBar.append(legend);
 card.append(teamBar);
 const pillars=el('div','mystic-pillars');
 for(const [label,val,dotCls] of [['Box office',proj.remainingBoxOffice,'seg-box'],['Awards',proj.remainingAwards,'seg-aw'],['Reception',proj.remainingReception,'seg-rec']]){
  const pill=el('div','mystic-pillar');
  const lbl=el('span','pillar-label');lbl.append(el('i','pillar-dot '+dotCls),document.createTextNode(label));
  pill.append(lbl,el('strong','',`${fmtSigned(val)} pts`));
  pillars.append(pill);
 }
 card.append(pillars);
 const posBox=Math.max(0,proj.remainingBoxOffice),posAw=Math.max(0,proj.remainingAwards),posRec=Math.max(0,proj.remainingReception);
 const posSum=posBox+posAw+posRec;
 if(posSum>0){
  const split=el('div','upside-split');
  split.setAttribute('aria-label','Remaining upside split between box office, awards, and reception');
  for(const [cls,val,lbl] of [['seg-box',posBox,'Box office'],['seg-aw',posAw,'Awards'],['seg-rec',posRec,'Reception']]){
   if(!val)continue;
   const seg=el('span',cls);seg.style.width=`${(val/posSum)*100}%`;seg.title=`${lbl}: +${val.toLocaleString('en-GB')} pts (${Math.round((val/posSum)*100)}%)`;
   split.append(seg);
  }
  card.append(split);
 }
 // Rival-aware Next event watch & ratings boundary watch
 const todayIso=new Date().toISOString().slice(0,10);
 const nextEv=(state.ledger?.coverage||[]).filter(e=>e.date>=todayIso&&!String(e.status||'').startsWith('available')).sort((a,b)=>a.date.localeCompare(b.date))[0]||null;
 const isRatingEv=!!(nextEv&&/metacritic|letterboxd/i.test(nextEv.name));
 const cliffItems=[];
 for(const f of state.films){
  const p=filmPred(f);
  for(const w of p?.ratingsWatch||[])cliffItems.push({film:f,w});
 }
 const leagueName=activeLeague();
 const peers=leagueName&&state.rows.length?leaguePeers(leagueName).filter(r=>!sameTeam(r,state.team)):[];
 const rivalFilmCounts=new Map();
 for(const peer of peers.slice(0,5)){
  for(const f of teamFilms(peer)){
   if(!state.films.includes(f)&&filmPred(f))rivalFilmCounts.set(f,(rivalFilmCounts.get(f)||0)+1);
  }
 }
 const rivalSet=new Set(rivalFilmCounts.keys());
 const metric=f=>isRatingEv?(filmPred(f)?.projectedRemainingReception||0):(filmPred(f)?.projectedRemainingAwards||0);
 const rootFor=state.films.filter(f=>metric(f)>0).sort((a,b)=>((!rivalSet.has(b)?1:0)-(!rivalSet.has(a)?1:0))||metric(b)-metric(a)).slice(0,2);
 const watchOut=[...rivalFilmCounts.keys()].filter(f=>metric(f)>0).sort((a,b)=>metric(b)-metric(a)||rivalFilmCounts.get(b)-rivalFilmCounts.get(a)).slice(0,2);
 if(nextEv||cliffItems.length){
  const watch=el('div','next-watch');
  const title=nextEv?`Next event watch · ${nextEv.name} (${date(nextEv.date)})`:'Ratings boundary watch';
  watch.append(el('strong','next-watch-title',title));
  if(rootFor.length||watchOut.length){
   const list=el('div','next-watch-list');
   const unit=isRatingEv?'rec.':'aw.';
   for(const f of rootFor)list.append(el('span','watch-pill watch-for',`Root for: ${f} (+${metric(f)} ${unit})`));
   for(const f of watchOut)list.append(el('span','watch-pill watch-against',`Watch out: ${f} (+${metric(f)} ${unit})`));
   watch.append(list);
  }
  if(cliffItems.length){
   const clist=el('div','next-watch-list');
   for(const {film,w} of cliffItems.slice(0,4)){
    clist.append(el('span','cliff-badge',`${film}: ${fmtCliff(w)}`));
   }
   watch.append(clist);
  }
  card.append(watch);
 }
 const foot=el('p','help mystic-foot',`Built on ${proj.officialTotal.toLocaleString('en-GB')} official pts · Remaining upside converges to zero after 14 Mar 2027 · Last updated ${timestamp(state.mystic.lastUpdated)}.`);
 card.append(foot);
 if(proj.unverifiedBoxCount>0){
  card.append(el('p','breakdown-incomplete',`${proj.unverifiedBoxCount} film${proj.unverifiedBoxCount===1?' has':'s have'} unverified post-October box office data; already-banked box office is treated conservatively.`));
 }
 box.append(card);
}
function render(){const s=state.data?.scores||{};const have=state.films.length>0;$('#dashboard').hidden=!have;$('#setupBody').hidden=have&&!state.editing;$('#editSetup').hidden=!have||state.editing;$('.setup').classList.toggle('minimised',have&&!state.editing);$('#filmCount').textContent=state.films.length+'/8';$('#teamTitle').textContent=state.team?.displayName||'Your films';$('#teamMeta').textContent=state.team?[state.team.leagueName,`Official rank #${Number(state.team.ranking).toLocaleString()}`].filter(Boolean).join(' · '):($('#leagueInput').value?`Mini-league: ${$('#leagueInput').value}`:'Manual line-up');let unknown=state.films.filter(f=>s[f]===undefined);let sum=state.films.reduce((a,f)=>a+(s[f]??0),0);displayScore(state.team&&state.rows.some(r=>sameTeam(r,state.team))?state.team.score:unknown.length?null:sum);let mismatch=state.team&&!unknown.length&&sum!==state.team.score;$('#scoreNote').textContent=unknown.length?'Some film scores are unavailable.':mismatch?`Latest official team total: ${state.team.score.toLocaleString()} pts. Data snapshots differ.`:'Film scores reconstructed from the official leaderboard.';let box=$('#films');box.replaceChildren();state.films.forEach((film,i)=>{const row=el('div','film');row.append(el('span','film-index',String(i+1).padStart(2,'0')));const toggle=el('button','film-toggle');toggle.setAttribute('aria-expanded',String(state.openFilm===film));toggle.setAttribute('aria-label',`${film}, ${s[film]===undefined?'score unavailable':s[film]+' points'}, show scoring details`);const titleWrap=el('span','film-title-wrap');titleWrap.append(el('span','film-name',film));const pred=filmPred(film);if(pred){const projLine=el('span','film-proj',`✦ Proj. ${pred.projectedFinalPoints.toLocaleString('en-GB')} pts (${fmtSigned(pred.projectedRemainingPoints)} rem.)`);for(const w of (pred.ratingsWatch||[]).slice(0,1))projLine.append(' ',el('span','cliff-badge',fmtCliff(w)));titleWrap.append(projLine)}toggle.append(titleWrap,el('span','film-points',s[film]===undefined?'Unavailable':`${s[film]} pts ${state.openFilm===film?'−':'+'}`));toggle.onclick=()=>openDetail(film);row.append(toggle);const rm=el('button','remove','×');rm.setAttribute('aria-label',`Remove ${film}`);rm.onclick=()=>{state.films.splice(i,1);state.team=null;state.openFilm=null;save();render()};row.append(rm);if(state.openFilm===film)row.append(filmDetail(film));box.append(row)});renderMysticLineup();renderTeamBreakdown();renderLeague();renderStats();renderFeed();pulse();overview()}
function awardDate(label){return label.startsWith('Gotham')?(label.includes('nominations')?'2026-10-27':'2026-11-30'):label.startsWith('AARP')?'2026-11-23':label.startsWith('Independent')?'2026-12-02':label.startsWith('New York')?'2026-12-01':label.startsWith('National')?'2026-12-02':null}
function calculate(film){if(!calculations.has(film))calculations.set(film,reconcileScore(film,state.data?.scores?.[film],state.baseline,state.boxoffice,state.critics,state.data?.leaderboardUpdated,state.future));return calculations.get(film)}
function detailRow(container,label,points,sub,signed=true){const row=el('div','detail-row');const left=el('span','',label);if(sub)left.append(el('div','detail-sub',sub));row.append(left,el('span','',`${signed&&points>0?'+':''}${Number(points).toLocaleString('en-GB')} pts`));container.append(row)}
function pendingReason(index){
 if(index===4)return ['Pending attribution','Date unconfirmed','Already included in your score. We check each refresh for evidence explaining the remaining points.'];
 const critics=index===2;
 const source=critics?'Metacritic':'Letterboxd';
 const day=state.ledger?.coverage?.find(e=>e.name===source+' scoring')?.date||(critics?'2027-01-04':'2027-03-01');
 const label=new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date());
 const what=critics?'Critics points use Metacritic scores. Critics’ awards count under Awards.':'Audience points use Letterboxd ratings.';
 return [critics?'Critics scoring':'Audience scoring',label,what+' '+(today<day?'Points appear after Vulture updates the standings.':'We’re waiting for scoring-day evidence to confirm this breakdown.')];
}
let dismissReason=()=>{};
function showReason(button,parts,pinned=false){
 dismissReason();
 const hint=$('#pendingReason');
 const events=new AbortController();
 const options={signal:events.signal};
 const [title,day,copy]=parts;
 hint.replaceChildren(el('strong','',title),el('b','',day),el('span','',copy));
 hint.hidden=false;
 button.setAttribute('aria-expanded','true');
 button.dataset.pinned=String(pinned);
 function position(){
  const r=button.getBoundingClientRect();
  const bottom=Math.min(innerHeight,$('#dock').getBoundingClientRect().top)-12;
  const width=hint.offsetWidth,height=hint.offsetHeight;
  const centre=r.left+r.width/2;
  const x=Math.max(12,Math.min(centre-width/2,innerWidth-width-12));
  const above=r.bottom+height+12>bottom&&r.top>bottom-r.bottom;
  hint.classList.toggle('above',above);
  hint.style.left=x+'px';
  hint.style.top=Math.max(8,Math.min(bottom-height,above?r.top-height-10:r.bottom+10))+'px';
  hint.style.setProperty('--tip',Math.min(width-18,Math.max(18,centre-x))+'px');
 }
 position();
 function close(){
  events.abort();
  hint.hidden=true;
  button.setAttribute('aria-expanded','false');
  delete button.dataset.pinned;
  dismissReason=()=>{};
 }
 dismissReason=close;
 document.addEventListener('pointerdown',e=>{
  if(!button.contains(e.target)&&!hint.contains(e.target))close();
 },options);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()},options);
 window.addEventListener('resize',position,options);
 window.addEventListener('scroll',close,options);
 $('#breakdownPanel').addEventListener('toggle',close,options);
 if(!pinned){
  button.addEventListener('pointerleave',e=>{if(!hint.contains(e.relatedTarget))close()},options);
  button.addEventListener('blur',close,options);
 }
}
function renderTeamBreakdown(){dismissReason();const root=$('#teamBreakdown');root.replaceChildren();if(!state.films.length)return;if(!state.ledger&&!state.baseline)return;
const totals=[0,0,0,0,0];let matched=0;
for(const film of state.films){
 const x=calculate(film);if(!x)continue;
 const r=x.reconciled;
 if(r)matched++;
 const base=x.baseline,obs=x.boxObservation;
 const awards=r?.awards??base?.awards??0;
 const box=r?.box??(obs?.asOf&&Date.parse(obs.asOf)<=Date.parse(state.data.leaderboardUpdated)?obs.score:base?.boxOffice)??0;
 const parts=[box,awards,r?.criticPerformance||0,r?.audience||0];
 if(!r&&(box<0||awards<0||box+awards>x.official))parts.fill(0);
 parts.push(x.official-parts.reduce((a,b)=>a+b,0));parts.forEach((n,i)=>totals[i]+=n)
}
const wrap=el('div','breakdown-summary');
const hint=el('div','pending-hint');
hint.id='pendingReason';
hint.hidden=true;
hint.setAttribute('role','status');
['Box office','Awards','Critics','Audience','Pending attribution'].forEach((label,i)=>{
 if(i===4&&!totals[i])return;
 const pending=(i===2||i===3)&&!totals[i]&&matched<state.films.length;
 const tile=el('div');
 const content=pending||i===4?el('button','pending-tile'):tile;
 content.append(el('strong','',pending?'Pending':fmtPts(totals[i])),el('span','',label));
 if(content!==tile){
  const reason=pendingReason(i);
  content.setAttribute('aria-controls',hint.id);
  content.setAttribute('aria-expanded','false');
  content.onpointerenter=e=>{
   if(e.pointerType==='mouse'&&!content.dataset.pinned)showReason(content,reason);
  };
  content.onfocus=()=>{if(content.matches(':focus-visible')&&!content.dataset.pinned)showReason(content,reason)};
  content.onclick=()=>content.dataset.pinned==='true'?dismissReason():showReason(content,reason,true);
  tile.append(content);
 }
 wrap.append(tile);
});
root.append(wrap,hint);
root.append(el('p','help',matched===state.films.length?'All film totals match the leaderboard. Category splits are reconstructed.':matched+' of '+state.films.length+' film totals match. Partial splits are estimates.'))}
function filmDetail(film){const d=el('div','film-detail'),info=calculate(film);d.append(el('h4','',`How ${film} has scored`));if(!info){d.append(el('p','','No leaderboard total is available for this film.'));return d}d.append(el('strong','help',info.reconciled?'Breakdown matches total':info.baseline||info.boxObservation?'Partial breakdown':'Awaiting attribution'));const b=info.baseline,rec=info.reconciled,live=info.boxObservation,cc=info.critics;d.append(el('p','',`Reconstructed leaderboard total: ${info.official} points.`));if(rec){detailRow(d,'Box office',rec.box);detailRow(d,'Awards',rec.awards);if(rec.criticPerformance)detailRow(d,'Metacritic',rec.criticPerformance);if(rec.audience)detailRow(d,'Letterboxd',rec.audience);d.append(el('p','verified-note','These components add up to the leaderboard total. The breakdown is independently reconstructed, not an official event-by-event ledger.'));if(rec.boxEvidence){d.append(el('p','breakdown-incomplete',rec.boxEvidence.note));let source=el('p','source-line');addSource(source,rec.boxEvidence.url,'Weekend estimate source');d.append(source)}}else d.append(el('p','breakdown-incomplete',info.ambiguous?'More than one category split fits the leaderboard total.':'The available category results do not yet add up to the leaderboard total, so no complete split is shown.'));
if(b){d.append(el('h4','','Earlier box-office and awards snapshot'));detailRow(d,'Box office',b.boxOffice);if(b.boxOffice){const bonuses=(b.boxBonuses||[]).reduce((n,x)=>n+x.points,0);detailRow(d,'Domestic gross points',b.boxOffice-bonuses);for(const event of b.boxBonuses||[])detailRow(d,event.label,event.points)}detailRow(d,'Awards',b.awards);for(const event of b.awardEvents||[])detailRow(d,`${awardDate(event.label)?date(awardDate(event.label))+' · ':''}${event.label}`,event.points,event.categories);if(b.caveat)d.append(el('p','breakdown-incomplete',b.caveat));d.append(el('p','',state.baseline.note));let src=el('p','source-line');addSource(src,state.baseline.source,'Independent tally');d.append(src)}
if(live){d.append(el('h4','','Box Office Mojo · latest complete weekend'));d.append(el('p','',`Through ${date(live.asOf)}: $${(live.gross/1000000).toFixed(1)}m domestic, ${live.score} calculated points and ${live.weeksAtNumberOne} No. 1 weekend${live.weeksAtNumberOne===1?'':'s'}. This can be newer than Vulture’s leaderboard.`));for(const event of live.events)detailRow(d,`${date(event.date)} · ${event.label}`,event.points);let src=el('p','source-line');addSource(src,live.url,'Box Office Mojo');d.append(src)}
if(cc.length){d.append(el('h4','',`Critics Choice nominations · ${rec?.critics?'included in matching reconstruction':'not confirmed in total'}`));d.append(el('p','',`${cc.length} nominations · ${cc.reduce((a,n)=>a+n.points,0)} points under Vulture’s rules.`));for(const n of cc)detailRow(d,n.category,n.points);let src=el('p','source-line');addSource(src,cc[0].url,'Critics Choice Association');d.append(src)}
for(const event of state.future){const results=event.results.filter(r=>sameFilm(r.film,film));if(!results.length)continue;d.append(el('h4','',event.title));d.append(el('p','',`Scoring status: ${rec?.included?.includes(event.id)?'part of a matching reconstruction':'not confirmed in the leaderboard'}.`));for(const result of results){detailRow(d,result.category,result.points);if(result.url&&result.url!==event.source){let evidence=el('p','source-line');addSource(evidence,result.url,result.source||'Result source');d.append(evidence)}}let src=el('p','source-line');addSource(src,event.source,'Event source');d.append(src)}if(!b&&!cc.length&&!live&&!state.future.some(e=>e.results.some(r=>sameFilm(r.film,film)))){const confirmed=news.filter(n=>n.film===film);if(confirmed.length){d.append(el('h4','','Reported scoring events'));for(const n of confirmed)detailRow(d,`${date(n.date)} · ${n.title}`,n.points);let src=el('p','source-line');addSource(src,confirmed[0].url,'Vulture recap');d.append(src)}else d.append(el('p','','No individual scoring events are available yet.'))}
const pred=filmPred(film);
if(pred){
 d.append(el('h4','','✦ Mystic Ball end-of-season forecast'));
 const metaLine=el('p','',`${confidenceLabel(pred.confidence)} · ${sourceTierLabel(pred.sourceTier)} · Estimated plausible range ${pred.floor}–${pred.ceiling} pts.`);
 d.append(metaLine);
 detailRow(d,'Current official total',pred.currentOfficialPoints,null,false);
 detailRow(d,'Projected remaining box office',pred.projectedRemainingBoxOffice,pred.eligibleForBoxOffice?(pred.projectedFinalGrossMillions>0?`Est. final gross $${pred.projectedFinalGrossMillions.toFixed(1)}m (${pred.bankedBoxOffice} pts banked via ${pred.bankedBoxOfficeSource})`:'No additional theatrical box office projected'):'Ineligible for MFL box office (pre-Oct release or streaming)');
 detailRow(d,'Projected remaining awards',pred.projectedRemainingAwards,`Tier: ${pred.awardsTier} · ${pred.momentumNote}`);
 detailRow(d,'Projected remaining Metacritic (4 Jan)',pred.projectedRemainingMetacritic,pred.metacriticBanked?'Banked':'Unbanked');
 detailRow(d,'Projected remaining Letterboxd (1 Mar)',pred.projectedRemainingLetterboxd,pred.letterboxdBanked?'Banked':'Unbanked');
 detailRow(d,'Projected final total',pred.projectedFinalPoints,`Estimated range ${pred.floor}–${pred.ceiling} pts`,false);
 if(pred.boxOfficeStatus==='unverified')d.append(el('p','breakdown-incomplete','Box office for this post-October release is unverified in Box Office Mojo; banked box office is not inferred from official points.'));
 d.append(el('p','',pred.rationale));
}
d.append(el('p','','Metacritic points are due 4 January; Letterboxd points are due 1 March.'));return d}

function renderSourceStatus(feed){
 const ledger=state.ledger;if(!ledger){if(state.futureErrors.length)feed.append(el('p','breakdown-incomplete','Some awards sources are unavailable or incomplete.'));return}
 const details=el('details','source-status');const problems=(ledger.sourceHealth||[]).filter(x=>x.status!=='ok');const coverage=(ledger.coverage||[]).filter(x=>x.status==='not yet supported'||x.status.includes('unavailable')||x.status.includes('awaiting')||x.status.startsWith('partial')||x.status.startsWith('missing'));
 const summary=el('summary','',problems.length||coverage.length?`Data coverage: ${problems.length} source issue${problems.length===1?'':'s'} · ${coverage.length} event${coverage.length===1?' needs':'s need'} attention`:'Data sources and scoring coverage');details.append(summary);
 details.append(el('p','help',`Last tracker check: ${timestamp(ledger.generatedAt)}. Awards can be announced before the official leaderboard is updated.`));
 for(const source of ledger.sourceHealth||[]){const row=el('p','source-status-row');row.append(el('strong','',source.label+': '),document.createTextNode(source.status==='ok'?'checked successfully':'needs attention'));if(source.lastSuccess)row.append(document.createTextNode(' · last successful '+timestamp(source.lastSuccess)));for(const problem of source.problems||[])row.append(el('span','source-status-problem',problem));details.append(row)}
 details.append(el('h4','','Awards and rating coverage'));for(const item of ledger.coverage||[]){const row=el('p','source-status-row');row.append(el('strong','',item.name),document.createTextNode(' · '+date(item.date)+' · '+item.status));details.append(row)}
 const link=el('p','source-line');addSource(link,'data/ledger.json','Download sourced event ledger');details.append(link);feed.append(details)
}
function renderFeed(){
 if(state.films.length&&document.body.dataset.view!=='news')return;
 const feed=$('#feed');feed.replaceChildren();const groups=new Map();
 function add(id,title,day,result,source,type){if(!day)return;let g=groups.get(id);if(!g){g={id,title,date:day,source,type,results:[]};groups.set(id,g)}g.results.push(result)}
 for(const n of state.critics)add('critics-2026-12-04','Critics Choice nominations','2026-12-04',{film:n.film,label:n.category,points:n.points},n.url,'awards');
 for(const event of state.future)for(const n of event.results)add(event.id,event.title,event.date,{film:n.film,label:n.category,points:n.points},event.source,event.type||'awards');
 const coveredNames=Object.keys(state.baseline?.films||{});for(const n of news)if(!coveredNames.some(f=>sameFilm(f,n.film)))add('news-'+n.title+'-'+n.date,n.title,n.date,{film:n.film,label:n.description,points:n.points},n.url,'awards');
 for(const [film,record] of Object.entries(state.baseline?.films||{}))for(const e of record.awardEvents||[]){const day=awardDate(e.label);const org=e.label.split(' · ')[0];add(`historic-${org}-${day}`,`${org} · ${e.label.includes('nominations')?'nominations':'results'}`,day,{film,label:e.categories||e.label,points:e.points},state.baseline.source,'awards')}
 for(const [film,record] of Object.entries(state.boxoffice?.films||{}))for(const e of record.events||[])add('box-'+e.date,'Domestic box office · week ending '+date(e.date),e.date,{film,label:e.label,points:e.points},e.url,'box');
 for(const c of state.data?.changes||[])add('leaderboard-'+c.date.slice(0,10),'Official leaderboard update',c.date,{film:c.film,label:`${c.before} → ${c.after} points`,points:c.delta},state.data.leaderboardUrl,'leaderboard');
 const selected=selectFeedCards([...groups.values()],state.filter==="league"?"mine":state.filter,state.filter==="league"?[...new Set(peersNow().flatMap(teamFilms))]:state.films,sameFilm);
 if(!selected.events.length&&!selected.changes.length){const empty=state.filter==='mine'&&!state.films.length?'Choose your films to see their updates here.':state.filter==='mine'?'No updates for your films yet.':'No '+(state.filter==='awards'?'awards':state.filter==='box'?'box office':'season')+' updates yet.';feed.append(el('p','empty',empty));upcoming(feed);renderSourceStatus(feed);return}
 const changesSection=el('details','leaderboard-changes');changesSection.open=!!state.leaderboardOpen;changesSection.addEventListener('toggle',()=>{state.leaderboardOpen=changesSection.open});if(selected.changes.length){changesSection.append(el('summary','',`Official leaderboard changes · ${selected.changes.length} update${selected.changes.length===1?'':'s'}`),el('p','help','These are total score changes published by Vulture. They can include several events and may overlap with the awards and box-office updates above; the leaderboard does not identify their causes.'));}
 const limit=state.feedShown||(state.films.length?8:5);
 const visibleEvents=selected.events.slice(0,limit);
 for(const card of [...visibleEvents,...selected.changes]){const byFilm=new Map();for(const r of card.results){let key=[...byFilm.keys()].find(f=>sameFilm(f,r.film))||r.film;let x=byFilm.get(key)||{film:key,points:0,items:[]};x.points+=r.points;x.items.push(r);byFilm.set(key,x)}const films=[...byFilm.values()].sort((a,b)=>b.points-a.points||a.film.localeCompare(b.film));const yours=films.filter(x=>state.films.some(f=>sameFilm(f,x.film)));const section=el('article','feed-card');const button=el('button','feed-card-toggle');button.setAttribute('aria-expanded',String(state.feedOpen.has(card.id)));let top=el('span','feed-card-body');top.append(el('span','event-date',date(card.date)),el('strong','feed-card-title',card.title),el('span','feed-card-meta',`${films.length} film${films.length===1?'':'s'} · ${films.reduce((n,f)=>n+f.points,0)} ${card.type==='leaderboard'?'changed':'reported'} pts · ${films[0].film} ${films[0].points>=0?'+':''}${films[0].points}`));if(yours.length){let own=el('span','feed-own');const entries=[{film:'Your films',points:yours.reduce((sum,x)=>sum+x.points,0)},...yours];
 for(const x of entries){
  const item=el('span','update-line');
  item.append(el('span','',x.film),el('strong','',fmtSigned(x.points)+' pts'));
  own.append(item)
 }top.append(own)}eventImpact(card,films,yours,top);button.append(top,el('span','feed-arrow',state.feedOpen.has(card.id)?'−':'+'));button.onclick=()=>{state.feedOpen.has(card.id)?state.feedOpen.delete(card.id):state.feedOpen.add(card.id);renderFeed()};section.append(button);
 if(state.feedOpen.has(card.id)){let detail=el('div','feed-card-detail');detail.append(el('p','help',card.type==='box'?'Points calculated from weekend gross, milestones and No. 1 finishes. Official scoring may use a different cut-off.':card.type==='awards'?'Points follow published rules. Results are sourced but their inclusion in the official leaderboard is not confirmed.':card.type==='critical'||card.type==='audience'?'Scoring-day observations are sourced individually. The official leaderboard may not yet include these points.':'Changes in the published leaderboard; the reason for each change may be unknown.'));for(const x of films){let row=el('div','feed-film');let title=el('div','feed-film-title',x.film);if(state.films.some(f=>sameFilm(f,x.film)))title.append(el('span','tag','YOUR FILM'));let line=el('div','feed-film-head');line.append(title,el('strong','',`${x.points>=0?'+':''}${x.points} pts`));row.append(line);for(const r of x.items)row.append(el('p','',`${r.label} · ${r.points>=0?'+':''}${r.points} pts`));detail.append(row)}if(card.source)addSource(detail,card.source,'Source');section.append(detail)}(card.type==='leaderboard'?changesSection:feed).append(section)}
 if(selected.events.length>limit){const more=el('button','outline',`Show older updates (${selected.events.length-limit} more)`);more.type='button';more.onclick=()=>{state.feedShown=limit+12;renderFeed()};feed.append(more)}
 if(selected.changes.length)feed.append(changesSection);
 upcoming(feed);renderSourceStatus(feed);
}

async function findTeams(){const query=$('#teamSearch').value.trim().toLocaleLowerCase();const results=$('#results');results.replaceChildren();if(query.length<2){$('#searchStatus').textContent='Enter at least two characters.';return}$('#searchStatus').textContent='Searching…';let directoryRows;
try{directoryRows=await allTeams()}catch{directoryRows=[]}
if(query!==$('#teamSearch').value.trim().toLocaleLowerCase())return;
if(!directoryRows.length){$('#searchStatus').textContent='Leaderboard unavailable. You can still choose films manually.';return}const found=directoryRows.filter(r=>(r.displayName||'').toLocaleLowerCase().includes(query)||(r.leagueName||'').toLocaleLowerCase().includes(query));$('#searchStatus').textContent=found.length?`${found.length.toLocaleString()} matching teams${found.length>30?' · showing the first 30':''}`:'No teams found. Check the spelling or try your mini-league.';for(const r of found.slice(0,30)){const button=el('button','result'),left=el('span');left.append(el('b','',r.displayName||'Unnamed team'),el('small','',[r.leagueName||'No mini-league',`Rank #${r.ranking}`].join(' · ')));button.append(left,el('strong','',`${r.score} pts ↗`));button.onclick=()=>{let films=teamFilms(r);if(films.length!==8||films.some(f=>state.data.scores[f]===undefined)){$('#searchStatus').textContent='This line-up contains a title we cannot reliably identify. Please choose the films manually.';return}state.rows=directoryRows;location.hash="home";state.team=teamSummary(r);state.films=films;state.editing=false;state.compared=null;state.shown=10;$('#leagueInput').value=r.leagueName||'';results.replaceChildren();$('#searchStatus').textContent='Team loaded. Your selection is saved on this device.';save();render();$('#dashboard').scrollIntoView({behavior:'smooth',block:'start'})};results.append(button)}}
function leaguePeers(name){return state.rows.filter(r=>(r.leagueName||'').trim()===name).sort((a,b)=>b.score-a.score||a.ranking-b.ranking)}
function syncLeagueModeButtons(){
 const isMystic=state.leagueMode==='mystic'&&!!state.mystic;
 $('#leagueModeOfficial').classList.toggle('active',!isMystic);
 $('#leagueModeOfficial').setAttribute('aria-pressed',String(!isMystic));
 $('#leagueModeMystic').classList.toggle('active',isMystic);
 $('#leagueModeMystic').setAttribute('aria-pressed',String(isMystic));
 $('#leagueModeMystic').disabled=!state.mystic;
}
function renderLeague(){
 $('#mysticLineup #simulations')?.remove();
 if(!['standings','forecast'].includes(document.body.dataset.view))return;
 const name=activeLeague();
 const section=$('#leagueOverview');section.hidden=!state.films.length||!name;if(section.hidden)return;
 $('#leagueTitle').textContent=name;syncLeagueModeButtons();
 const list=$('#leagueList');list.replaceChildren();
 const meta=$('#mysticLeagueMeta');meta.replaceChildren();meta.hidden=true;
 const peers=leaguePeers(name);if(document.body.dataset.view==='standings')trend(peers);$('#shareLeague').disabled=!peers.length;
 if(!state.rows.length){list.append(el('p','empty',state.leagueFailed?'League unavailable. Try Refresh.':state.ledger?'No matching league found.':'Loading league standings…'));return}
 if(!peers.length){list.append(el('p','empty','No matching mini-league found in this snapshot. Check the exact name.'));return}
 const isMystic=state.leagueMode==='mystic'&&state.mystic&&typeof MysticBall!=='undefined';
 if(!isMystic){
  let yourIndex=peers.findIndex(r=>sameTeam(r,state.team));
  const summary=el('p','help',`${peers.length.toLocaleString()} teams${yourIndex>=0?` · your position #${peers.findIndex(r=>r.score===peers[yourIndex].score)+1}`:''}`);
  const gap=leagueGap(peers,peers[yourIndex]);
  if(gap)summary.append(el('span','lead-caption',gap));
  list.append(summary);
  let display=peers.slice(0,state.shown);if(yourIndex>=state.shown)display=[...display,peers[yourIndex]];
  display.forEach(r=>{
   let line=el('div','league-row'+(sameTeam(r,state.team)?' mine':''));
   let idx=peers.findIndex(t=>t.score===r.score);
   line.append(el('span','league-rank',`#${idx+1}`),el('span','name',(r.displayName||'Unnamed team')+(sameTeam(r,state.team)?' · You':'')),el('strong','league-points',`${Number(r.score).toLocaleString('en-GB')} pts`));
   if(!sameTeam(r,state.team)){let b=el('button','league-action','Compare');b.setAttribute('aria-label',`Compare with ${r.displayName}`);b.onclick=()=>{state.compared=r;state.compareMode='official';renderComparison()};line.append(b)}else{let spacer=el('span','league-action');spacer.setAttribute('aria-hidden','true');line.append(spacer)}
   list.append(line)
  });
  $('#moreLeague').hidden=state.shown>=peers.length;
 }else{
  const ranked=MysticBall.rankMiniLeague(peers,state.data?.scores||{},state.mystic,teamFilms);
  const yourIndex=ranked.findIndex(x=>sameTeam(x.peer,state.team));
  meta.hidden=false;scenarios(ranked,yourIndex,meta);
  const projection=$('#mysticLineup .mystic-card-head');
  if(projection){
   $('#mysticLineup .sim-strip')?.remove();
   const simEl=meta.querySelector('#simulations');
   const stripEl=meta.querySelector('.sim-strip');
   if(simEl)projection.after(simEl);
   if(stripEl)projection.after(stripEl);
  }
  meta.append(el('p','help mystic-banner',`✦ Mystic Ball projected final standings through the 2027 Oscars · Last updated ${timestamp(state.mystic.lastUpdated)}. Ranges are estimated plausible spreads, not guarantees.`));
  const summary=el('p','help',`${ranked.length.toLocaleString()} teams${yourIndex>=0?` · your projected position #${ranked[yourIndex].projectedRank} (official #${ranked[yourIndex].officialRank})`:''}`);
  list.append(summary,el('p','league-range-legend','Solid bar = banked · Light bar = projected gain · Dot = projected final · Line = est. range'));
  let display=ranked.slice(0,state.shown);if(yourIndex>=state.shown)display=[...display,ranked[yourIndex]];
  const scaleMax=Math.max(...display.map(e=>e.ceiling),1);
  display.forEach(entry=>{
   const r=entry.peer,mine=sameTeam(r,state.team);
   const line=el('div','league-row league-row-mystic'+(mine?' mine':''));
   const rankCell=el('span','league-rank-wrap');
   rankCell.append(el('span','league-rank',`#${entry.projectedRank}`));
   const mv=entry.rankDelta;
   const badge=el('span','rank-move '+(mv>0?'up':mv<0?'down':'flat'),mv>0?`▲ ${mv}`:mv<0?`▼ ${Math.abs(mv)}`:'–');
   badge.title=`Official rank #${entry.officialRank}`;
   rankCell.append(badge);
   const nameCell=el('span','name-wrap');
   nameCell.append(el('span','name',(r.displayName||'Unnamed team')+(mine?' · You':'')),el('span','league-sub',`Official ${entry.currentOfficial.toLocaleString('en-GB')} · ${fmtSigned(entry.remaining)} rem. · Est. ${entry.floor.toLocaleString('en-GB')}–${entry.ceiling.toLocaleString('en-GB')}`),buildRangeBar(entry.currentOfficial,entry.projectedFinal,entry.floor,entry.ceiling,scaleMax));
   const ptsCell=el('strong','league-points',`${entry.projectedFinal.toLocaleString('en-GB')} pts`);
   line.append(rankCell,nameCell,ptsCell);
   if(!mine){let b=el('button','league-action','Compare');b.setAttribute('aria-label',`Compare Mystic Ball projection with ${r.displayName}`);b.onclick=()=>{state.compared=r;state.compareMode='mystic';renderComparison()};line.append(b)}else{let spacer=el('span','league-action');spacer.setAttribute('aria-hidden','true');line.append(spacer)}
   list.append(line);
  });
  $('#moreLeague').hidden=state.shown>=ranked.length;
 }
 renderComparison();
}
function comparisonTags(pred){
 if(!pred)return [];
 const tags=[];
 if(pred.projectedRemainingBoxOffice>0)tags.push('Box office');
 if(pred.projectedRemainingAwards>0)tags.push('Awards');
 if(pred.projectedRemainingReception!==0)tags.push('Reception');
 if(!tags.length)tags.push('Banked');
 return tags;
}
function renderComparison(){
 const box=$('#comparison');box.replaceChildren();let r=state.compared;if(!r)return;
 const card=el('div','compare-card');
 const head=el('div','compare-head');
 head.append(el('p','kicker',activeLeague()),el('h3','',`Your team vs ${r.displayName}`));
 if(state.mystic&&typeof MysticBall!=='undefined'){
  const sw=el('div','mode-switch');
  const bOff=el('button','mode-btn'+(state.compareMode==='official'?' active':''),'Official');bOff.type='button';
  bOff.onclick=()=>{state.compareMode='official';renderComparison()};
  const bMys=el('button','mode-btn'+(state.compareMode==='mystic'?' active':''),'✦ Mystic Ball');bMys.type='button';
  bMys.onclick=()=>{state.compareMode='mystic';renderComparison()};
  sw.append(bOff,bMys);head.append(sw);
 }
 card.append(head);
 const rival=teamFilms(r),own=state.films;
 const shared=own.filter(f=>rival.includes(f));
 const onlyOwn=own.filter(f=>!rival.includes(f));
 const onlyRival=rival.filter(f=>!own.includes(f));
 const isMystic=state.compareMode==='mystic'&&state.mystic&&typeof MysticBall!=='undefined';
 const scores=state.data?.scores||{};
 const ownOfficial=state.team&&state.rows.some(x=>sameTeam(x,state.team))?state.team.score:own.reduce((a,f)=>a+(scores[f]||0),0);
 const ownProj=isMystic?MysticBall.projectTeam(own,scores,state.mystic,state.mysticIndex):null;
 const rivProj=isMystic?MysticBall.projectTeam(rival,scores,state.mystic,state.mysticIndex):null;
 const rivOfficial=Number.isFinite(Number(r.score))?Number(r.score):rivProj?.officialTotal||0;
 // Match rankMiniLeague baseline (official team score + summed remaining upside)
 const ownVal=isMystic?ownOfficial+ownProj.remainingTotal:ownOfficial;
 const rivVal=isMystic?rivOfficial+rivProj.remainingTotal:rivOfficial;
 const gap=ownVal-rivVal;

 // Tale of the Tape scoreboard header
 const tape=el('div','compare-tape');
 const leftSide=el('div','tape-side');
 leftSide.append(el('span','tape-label','Your team'),el('strong','tape-score',`${ownVal.toLocaleString('en-GB')} pts`));
 const mid=el('div','tape-mid');
 const gapBadge=el('span','tape-gap '+(gap>0?'ahead':gap<0?'behind':'level'),gap>0?`+${gap.toLocaleString('en-GB')} ahead`:gap<0?`${gap.toLocaleString('en-GB')} behind`:'Level');
 mid.append(gapBadge,el('span','tape-meta',`${onlyOwn.length} unique · ${shared.length} shared`));
 const rightSide=el('div','tape-side tape-right');
 rightSide.append(el('span','tape-label',r.displayName),el('strong','tape-score',`${rivVal.toLocaleString('en-GB')} pts`));
 tape.append(leftSide,mid,rightSide);
 card.append(tape);

 if(isMystic){
  const ownUniqRem=onlyOwn.reduce((s,f)=>s+(filmPred(f)?.projectedRemainingPoints||0),0);
  const rivUniqRem=onlyRival.reduce((s,f)=>s+(filmPred(f)?.projectedRemainingPoints||0),0);
  const offGap=ownOfficial-rivOfficial;
  const statusStr=offGap>0?`You’re ${offGap.toLocaleString('en-GB')} pts ahead of ${r.displayName}`:offGap<0?`You’re ${Math.abs(offGap).toLocaleString('en-GB')} pts behind ${r.displayName}`:`You’re level with ${r.displayName}`;
  card.append(el('p','help compare-summary',`${statusStr}. Your ${onlyOwn.length} unique film${onlyOwn.length===1?'':'s'} are projected for ${fmtSigned(ownUniqRem)} remaining vs their ${fmtSigned(rivUniqRem)}.`));
 }
 const missingRival=onlyRival.filter(f=>scores[f]===undefined&&!filmPred(f));
 if(rival.length!==8)card.append(el('p','help','This line-up could not be split into 8 films cleanly and may need checking.'));
 else if(missingRival.length)card.append(el('p','help',`${missingRival.length} rival title${missingRival.length===1?' is':'s are'} not yet mapped in the film breakdown (held at +0 remaining; official team total still includes ${missingRival.length===1?'it':'them'}).`));

 // Sort deciders by highest impact; scale Mystic bars by remaining upside to match sort order
 const sortKey=f=>isMystic?(filmPred(f)?.projectedRemainingPoints??-Infinity):(scores[f]??-Infinity);
 const ownSorted=[...onlyOwn].sort((a,b)=>sortKey(b)-sortKey(a));
 const rivSorted=[...onlyRival].sort((a,b)=>sortKey(b)-sortKey(a));
 const allUnique=[...ownSorted,...rivSorted];
 const barMax=Math.max(1,...allUnique.map(f=>Math.abs(isMystic?(filmPred(f)?.projectedRemainingPoints||0):(scores[f]||0))));

 const cols=el('div','compare-films compare-deciders'+(isMystic?' compare-films-mystic':''));
 for(const [title,arr,sideCls] of [['Only your team',ownSorted,'side-own'],[`Only ${r.displayName}`,rivSorted,'side-rival']]){
  const c=el('div','compare-col '+sideCls);
  const colTotal=arr.reduce((s,f)=>s+(isMystic?(filmPred(f)?.projectedRemainingPoints||0):(scores[f]||0)),0);
  const ch=el('div','compare-col-head');
  ch.append(el('h4','',title),el('span','compare-col-sum',isMystic?`${fmtSigned(colTotal)} rem.`:`${colTotal.toLocaleString('en-GB')} pts`));
  c.append(ch);
  if(!arr.length){c.append(el('p','help','None'));cols.append(c);continue}
  for(const f of arr){
   const pred=isMystic?filmPred(f):null;
   const off=scores[f];
   const val=isMystic?(pred?.projectedRemainingPoints||0):(off||0);
   const pct=Math.max(off===undefined&&!pred?0:3,Math.min(100,(Math.abs(val)/barMax)*100));
   if(!isMystic){
    const item=el('div','compare-decider-row');
    const row=el('div','compare-film-row');
    row.append(el('span','',f),el('strong','',off===undefined?'Not mapped':`${Number(off).toLocaleString('en-GB')} pts`));
    const bar=el('div','compare-bar');const fill=el('span','compare-bar-fill');fill.style.width=`${pct}%`;bar.append(fill);
    item.append(row,bar);
    c.append(item);
   }else{
    const det=el('details','compare-mystic-item');
    const sum=el('summary','compare-film-row');
    const titleSpan=el('span','compare-film-title');
    titleSpan.append(el('span','',f));
    if(pred){
     const tagWrap=el('span','compare-tags');
     for(const t of comparisonTags(pred))tagWrap.append(el('span','tag mystic-tag',t));
     titleSpan.append(tagWrap);
    }
    const ptsWrap=el('span','compare-pts-wrap');
    if(pred){
     const topPts=el('strong','',`${pred.currentOfficialPoints} → ${pred.projectedFinalPoints} pts`);
     topPts.append(el('span','compare-chevron','⌄'));
     ptsWrap.append(topPts,el('span','compare-rem',`${fmtSigned(pred.projectedRemainingPoints)} rem.`));
    }else{
     ptsWrap.append(el('strong','',off===undefined?'Not mapped':`${Number(off).toLocaleString('en-GB')} pts`));
    }
    sum.append(titleSpan,ptsWrap);
    const bar=el('div','compare-bar');const fill=el('span','compare-bar-fill');fill.style.width=`${pct}%`;bar.append(fill);
    det.append(sum,bar);
    if(pred)det.append(el('p','compare-rationale',pred.rationale));
    c.append(det);
   }
  }
  cols.append(c);
 }
 card.append(cols);

 // Shared films collapsed by default
 const sharedDet=el('details','compare-shared');
 sharedDet.append(el('summary','',`Shared films (${shared.length}) — cancel out in this matchup`));
 if(!shared.length){
  sharedDet.append(el('p','help','No shared films.'));
 }else{
  for(const f of shared){
   const pred=isMystic?filmPred(f):null;
   const off=scores[f];
   const row=el('p','compare-film-row');
   const ptsText=isMystic&&pred?`${pred.currentOfficialPoints} → ${pred.projectedFinalPoints} pts`:(off===undefined?'Not mapped':`${Number(off).toLocaleString('en-GB')} pts`);
   row.append(el('span','',f),el('strong','',ptsText));
   sharedDet.append(row);
  }
 }
 card.append(sharedDet);
 box.append(card);card.scrollIntoView({behavior:'smooth',block:'nearest'})
}
function renderStats(){
 if(state.films.length&&document.body.dataset.view!=='picks')return;
 if(!state.data)return;
 const noteBox=$('#mysticStatsNote');
 if(noteBox){
  noteBox.replaceChildren();
  if(state.mystic)noteBox.append(mysticMethodologyNote());
 }
 const list=$('#statsList');list.replaceChildren();
 const query=$('#statsSearch').value.trim().toLocaleLowerCase(),mine=$('#statsMine').checked,sort=$('#statsSort').value;
 const showMystic=sort==='mysticFinal'||sort==='mysticRemaining'||Boolean($('#statsMystic')?.checked);
 const tally={};for(const e of state.critics)tally[e.film]=(tally[e.film]||0)+e.points;
 const films=Object.keys(state.data.scores).filter(f=>f.toLocaleLowerCase().includes(query)&&(!mine||state.films.includes(f)));
 const stat=f=>sort==='mysticFinal'?filmPred(f)?.projectedFinalPoints:sort==='mysticRemaining'?filmPred(f)?.projectedRemainingPoints:sort==='box'?calculate(f)?.reconciled?.box:sort==='awardTotal'?calculate(f)?.reconciled?.awards:sort==='awards'?(tally[f]||0):state.data.scores[f];
 films.sort((a,b)=>sort==='name'?a.localeCompare(b):(stat(b)??-Infinity)-(stat(a)??-Infinity)||a.localeCompare(b));
 if(!films.length)list.append(el('p','empty','No films match this filter.'));
 for(const f of films.slice(0,state.statsShown)){
  let row=el('div','stats-film'),b=el('button');
  b.setAttribute('aria-expanded',String(state.statsFilm===f));
  b.setAttribute('aria-label',`${f}: ${state.data.scores[f]} points. Show details`);
  let titleWrap=el('span','stat-title-wrap');
  let title=el('span','stat-title',f);
  if(state.films.includes(f))title.append(el('span','tag','YOUR FILM'));
  titleWrap.append(title);
  const pred=filmPred(f);
  if(showMystic&&pred){
   const sub=el('span','stat-mystic-sub',`Official ${pred.currentOfficialPoints} · BO ${fmtSigned(pred.projectedRemainingBoxOffice)} · Awards ${fmtSigned(pred.projectedRemainingAwards)} · Rec ${fmtSigned(pred.projectedRemainingReception)} · ${confidenceLabel(pred.confidence)} (${sourceTierLabel(pred.sourceTier)})`);
   titleWrap.append(sub);
  }
  const value=stat(f);
  let numText=value===undefined?'Unavailable':`${value} ${sort==='awards'?'expected ':''}pts`;
  if(sort==='mysticRemaining'&&value!==undefined)numText=`${fmtSigned(value)} rem.`;
  else if(showMystic&&pred&&sort!=='mysticFinal'&&sort!=='mysticRemaining')numText=`${state.data.scores[f]} → ${pred.projectedFinalPoints} pts`;
  b.append(titleWrap,el('span','stat-number',numText),el('span','',state.statsFilm===f?'−':'+'));
  b.onclick=()=>{state.statsFilm=state.statsFilm===f?null:f;renderStats()};
  row.append(b);
  if(state.statsFilm===f)row.append(filmDetail(f));
  list.append(row);
 }
 $('#moreStats').hidden=state.statsShown>=films.length;
}
$('#statsSearch').addEventListener('input',()=>{state.statsShown=20;renderStats()});$('#statsSort').addEventListener('change',()=>{state.statsShown=20;renderStats()});$('#statsMine').addEventListener('change',()=>{state.statsShown=20;renderStats()});$('#statsMystic')?.addEventListener('change',()=>{state.statsShown=20;renderStats()});$('#moreStats').onclick=()=>{state.statsShown+=20;renderStats()};
$('#leagueModeOfficial').onclick=()=>{location.hash='standings';state.leagueMode='official';if(state.compared)state.compareMode='official';renderLeague()};
$('#leagueModeMystic').onclick=()=>{if(!state.mystic)return;location.hash='forecast';state.leagueMode='mystic';if(state.compared)state.compareMode='mystic';renderLeague()};
$('#editSetup').onclick=()=>{state.editing=true;$('#setupBody').hidden=false;$('.setup').classList.remove('minimised');$('#editSetup').hidden=true;$('#teamSearch').focus()};$('#searchButton').onclick=findTeams;$('#teamSearch').addEventListener('keydown',e=>{if(e.key==='Enter')findTeams()});$('#addFilm').onclick=()=>{const f=$('#filmSelect').value;if(!f)return;if(state.films.includes(f)){alert('That film is already in your line-up.');return}if(state.films.length>=8){alert('You can add up to eight films.');return}state.films.push(f);state.team=null;state.editing=state.films.length<8;save();render()};let leagueTimer;$('#leagueInput').addEventListener('input',()=>{save();state.compared=null;clearTimeout(leagueTimer);leagueTimer=setTimeout(async()=>{try{await loadLeague(activeLeague());render()}catch{$('#searchStatus').textContent='League unavailable'}},300)});$('#clearTeam').onclick=()=>{state.rows=[];state.films=[];state.team=null;state.editing=false;state.compared=null;$('#leagueInput').value='';save();render()};$('#moreLeague').onclick=()=>{state.shown+=20;renderLeague()};if($('#jumpAllFilms'))$('#jumpAllFilms').onclick=()=>{$('#stats')?.scrollIntoView({behavior:'smooth',block:'start'});setTimeout(()=>$('#statsSearch')?.focus({preventScroll:true}),350)};document.querySelectorAll('.filter').forEach(b=>b.onclick=()=>{state.filter=b.dataset.filter;document.querySelectorAll('.filter').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});renderFeed()});
setupViews();
boot();
