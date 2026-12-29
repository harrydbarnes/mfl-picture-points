'use strict';
const historyRows=[], forecastHistoryRows=[], calculations=new Map();
const activeLeague=()=>($('#leagueInput').value||state.team?.leagueName||'').trim();
const readCache=k=>{try{return JSON.parse(localStorage.getItem(key+k))}catch{return null}};
function cache(k,v){try{localStorage.setItem(key+k,JSON.stringify(v))}catch{}}
function totalAt(names,scores){return names.length&&names.every(n=>Number.isFinite(scores?.[n]))?names.reduce((s,n)=>s+scores[n],0):null}
function peersNow(){return activeLeague()?leaguePeers(activeLeague()):[]}
function updateGlobalRank(team){
 const rank=$('#globalRank');
 rank.replaceChildren();
 if(!team||!(team.ranking>0))return;
 const id=':rank:'+JSON.stringify([team.leagueName,team.displayName,team.movies]);
 const current=Number(team.ranking);
 const saved=readCache(id);
 const previous=saved?.current===current?saved.previous:saved?.current;
 if(!state.cached&&saved?.current!==current)cache(id,{current,previous});
 rank.append('Global rank #'+current.toLocaleString('en-GB'));
 if(previous&&previous!==current){
  const delta=previous-current;
  const badge=el('small','', (delta>0?'▲ ':'▼ ')+Math.abs(delta).toLocaleString('en-GB'));
  badge.title='Change since your previous recorded global rank';
  badge.setAttribute('aria-label',(delta>0?'Up ':'Down ')+Math.abs(delta)+' places globally');
  rank.append(badge)
 }
}
function leagueGap(peers,team){
 if(!team||peers.length<2)return '';
 const leading=peers[0].score===team.score;
 const gap=Math.abs(peers[leading?1:0].score-team.score);
 return !gap?'Joint first':leading?'Your lead · '+fmtPts(gap):fmtPts(gap)+' behind first'
}
function dateOnlyLabel(label){
 const parts=/^([A-Za-z]+) (\d+),/.exec(label);
 return parts?parts[2]+' '+parts[1].slice(0,3):label;
}
function pulse(){
 const root=$('#pulse');root.replaceChildren();
 const saved=state.films.length>0;
 document.body.classList.toggle('returning',saved);
 const stale=Date.now()-Date.parse(state.data.checkedAt)>3600000;
 const status=el('div','fresh'+(stale?' late':''));
 const age=Math.max(0,Math.floor((Date.now()-Date.parse(state.data.checkedAt))/60000));
 const elapsed=age<1?'just now':age<60?age+' min ago':age<1440?Math.floor(age/60)+'h ago':Math.floor(age/1440)+'d ago';
 const details=el('details','check-info');
 details.append(el('summary','',(state.data.leaderboardUpdated?dateOnlyLabel(state.data.leaderboardUpdated)+' · ':'')+(stale?'Last sync ':'Synced ')+elapsed));
 details.append(el('p','help','Vulture standings · '+(state.data.leaderboardUpdated||'date unknown')+' · Checked '+timestamp(state.data.checkedAt)));
 details.append(el('p','help','Automatic checks can be delayed. Refresh loads the latest published standings.'));
 status.append(details);
 const retry=el('button','text-button',manualRefreshPending?'Checking…':'Refresh ↻');
 retry.disabled=manualRefreshPending;
 retry.onclick=checkForUpdates;
 status.append(retry);
 root.append(status);
 const feedback=el('p','help',refreshFeedback);
 feedback.setAttribute('role','status');
 root.append(feedback);
 if(state.partial)root.append(el('p','late','Some detail sources could not load. Official standings remain available.'));
 if(!saved)return;
 const peers=peersNow(),me=peers.find(r=>sameTeam(r,state.team));
 const label=$('.dashboard-top .kicker');
 label.textContent=activeLeague()||'Your line-up';
 const note=$('#scoreNote');
 const meta=$('#teamMeta');
 meta.hidden=true;
 updateGlobalRank(me||(!activeLeague()?state.team:null));
 if(me){
  const place=peers.findIndex(r=>r.score===me.score)+1;
  label.textContent=activeLeague()+' · #'+place+' of '+peers.length;
  meta.textContent='';
  if(totalAt(state.films,state.data.scores)===me.score){
   const difference=peers.length>1?Math.abs(me.score-peers[place===1?1:0].score):0;
   const baseline=historyRows.filter(h=>Date.parse(h.time)<=Date.now()-604800000).at(-1);
   const prior=totalAt(state.films,baseline?.scores);
   const movement=prior===null?'':fmtSigned(me.score-prior)+' pts since '+date(baseline.time).replace(/ [0-9]{4}$/,'');
   const gap=peers.length===1?'Only team in this league':!difference?'Joint first':fmtPts(difference)+(place===1?' ahead':' behind first');
   note.textContent=[movement,gap.replaceAll(' ','\u00a0')].filter(Boolean).join(' · ');
  }
 }else if(!state.team)meta.textContent='';
 const previous=readCache(':visit');
 if(!state.previous)state.previous=previous||{};
 const changed=state.films.filter(n=>Number.isFinite(state.previous[n])&&state.previous[n]!==state.data.scores[n]);
 if(changed.length)root.append(el('p','change','Since your last visit · '+changed.map(n=>n+' '+fmtSigned(state.data.scores[n]-state.previous[n])).join(' · ')));
 if(!state.cached)cache(':visit',state.data.scores);
}
let chartMode='points';
function currentSnapshots(){
 if(typeof PictureRecap!=='undefined'){
  return PictureRecap.compactSnapshots(historyRows,state.data?.scores,state.data?.leaderboardUpdated,state.data?.checkedAt);
 }
 return historyRows;
}
function trend(peers){
 const root=$('#trend');root.replaceChildren();if(!peers.length)return;
 const snapshots=currentSnapshots();
 const section=el('details','history');section.open=snapshots.length>1;
 section.append(el('summary','','' + activeLeague() + ' · League history & gaps'));
 const own=peers.find(r=>sameTeam(r,state.team));
 const link=new URL('./',location.href);link.searchParams.set('league',activeLeague());
 if(typeof PictureRecap!=='undefined'&&snapshots.length>1){
  const series=PictureRecap.seasonSeriesData(peers,snapshots,own,teamFilms,activeLeague(),link.href,10);
  const head=el('div','chart-head');
  head.append(el('p','help',series.dateRange+' · '+snapshots.length+' official snapshots · current line-ups applied to recorded scores'));
  const toggle=el('div','mode-switch chart-switch');toggle.setAttribute('role','group');toggle.setAttribute('aria-label','History chart mode');
  const btnPts=el('button','mode-btn'+(chartMode==='points'?' active':''),'Points');btnPts.type='button';btnPts.setAttribute('aria-pressed',String(chartMode==='points'));
  const btnRank=el('button','mode-btn'+(chartMode==='rank'?' active':''),'Rank');btnRank.type='button';btnRank.setAttribute('aria-pressed',String(chartMode==='rank'));
  const canvas=el('canvas','season-chart');canvas.width=1080;canvas.height=520;canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',activeLeague()+' '+(chartMode==='rank'?'rank':'points')+' history from '+series.dateRange);
  const tip=el('div','chart-tooltip');tip.setAttribute('role','status');tip.setAttribute('aria-live','polite');
  let selectedIdx=-1;
  const renderTip=()=>{
   if(selectedIdx<0||selectedIdx>=series.dates.length){tip.replaceChildren(el('span','help','Hover or tap a date on the graph to inspect exact standings.'));return}
   const rows=series.teams.map(t=>({name:t.name,mine:t.mine,color:t.color,val:t.values[selectedIdx],rank:t.ranks[selectedIdx]})).filter(r=>Number.isFinite(r.val)||Number.isFinite(r.rank)).sort((a,b)=>(a.rank??999)-(b.rank??999));
   const headRow=el('strong','',series.labels[selectedIdx]+' ('+series.dates[selectedIdx]+')');
   const chips=el('div','chart-tip-grid');
   for(const r of rows){
    const item=el('span','chart-tip-item'+(r.mine?' mine':''));
    const dot=el('i','chart-tip-dot');dot.style.background=r.color;
    item.append(dot,document.createTextNode('#'+(r.rank??'–')+' '+r.name+' · '+(Number.isFinite(r.val)?Number(r.val).toLocaleString('en-GB')+' pts':'–')));
    chips.append(item);
   }
   tip.replaceChildren(headRow,chips);
  };
  const drawChart=()=>{
   const ctx=canvas.getContext('2d');if(!ctx)return;
   PictureRecap.drawSeasonChartFrame(ctx,canvas.width,canvas.height,series,chartMode,1,true,selectedIdx);
   btnPts.classList.toggle('active',chartMode==='points');btnPts.setAttribute('aria-pressed',String(chartMode==='points'));
   btnRank.classList.toggle('active',chartMode==='rank');btnRank.setAttribute('aria-pressed',String(chartMode==='rank'));
   canvas.setAttribute('aria-label',activeLeague()+' '+(chartMode==='rank'?'rank':'points')+' history from '+series.dateRange);
   renderTip();
  };
  const inspectAt=ev=>{
   const rect=canvas.getBoundingClientRect();if(!rect.width)return;
   const xPx=(ev.clientX-rect.left)*(canvas.width/rect.width);
   const idx=PictureRecap.nearestSnapshotIndex(series,xPx,canvas.width,true);
   if(idx!==selectedIdx){selectedIdx=idx;drawChart()}
  };
  canvas.addEventListener('pointermove',ev=>{if(ev.pointerType!=='touch')inspectAt(ev)});
  canvas.addEventListener('click',inspectAt);
  canvas.addEventListener('pointerleave',()=>{if(selectedIdx!==-1){selectedIdx=-1;drawChart()}});
  btnPts.onclick=()=>{chartMode='points';drawChart()};
  btnRank.onclick=()=>{chartMode='rank';drawChart()};
  toggle.append(btnPts,btnRank);head.append(toggle);
  section.append(head,canvas,tip);
  drawChart();
 }else{
  const week=historyRows.filter(x=>Date.parse(x.time)<=Date.now()-604800000).at(-1);
  const prior=week||historyRows[0];
  section.append(el('p','help',prior?'Since '+date(prior.time)+' · Current line-ups applied to recorded scores':'History begins with the next refresh.'));
 }
 const week=snapshots.filter(x=>Date.parse(x.date||x.time)<=Date.now()-604800000).at(-1);
 const prior=week||snapshots[0];
 for(const [i,r] of peers.slice(0,Math.max(10,state.shown)).entries()){
 const names=teamFilms(r),past=totalAt(names,prior?.scores);
 const line=el('div','trail');line.append(el('strong','',r.displayName),el('span','',fmtPts(r.score)+(past===null?'':' · '+fmtSigned(r.score-past))));
 const prev=prior&&peers.map(t=>totalAt(teamFilms(t),prior.scores));
 const move=prev&&prev.every(Number.isFinite)?1+prev.filter(x=>x>past).length-(1+peers.filter(x=>x.score>r.score).length):null;
 line.append(el('small','', (move==null?'':'Rank '+fmtSigned(move)+' · ')+(i?'Gap to first '+fmtPts(peers[0].score-r.score)+' · To previous '+fmtPts(peers[i-1].score-r.score):'Leader')));
 if(own&&own!==r){const picks=names.filter(n=>!state.films.includes(n)).sort((a,b)=>state.data.scores[b]-state.data.scores[a]);if(picks.length)line.append(el('small','','Top difference vs you · '+picks[0]+' '+fmtPts(state.data.scores[picks[0]])))}
 section.append(line)}
 root.append(section)
}
function upcoming(feed){
 const events=(state.ledger?.coverage||[]).filter(e=>e.date>=new Date().toISOString().slice(0,10)&&!e.status.startsWith('available')).sort((a,b)=>a.date.localeCompare(b.date));
 if(!events.length)return;
 const details=el('details','history');details.append(el('summary','','Up next · '+events[0].name+' · '+date(events[0].date)));
 details.append(action('Add dates to calendar',()=>calendarDownload(events)));
 for(const e of events){const days=Math.ceil((Date.parse(e.date)-Date.now())/86400000);details.append(el('p','help',date(e.date)+' · '+e.name+' · '+(days?'in '+days+' days':'today')))}feed.append(details)
}
function eventImpact(card,films,yours,top){
 if(card.type==='leaderboard')return;
 const day=new Date(state.data.leaderboardUpdated);
 const pending=Date.parse(card.date)>day.getTime();
 const pts=yours.reduce((s,x)=>s+x.points,0);
 top.append(el('span','impact',pending?'Pending official update':'Reported result'));
 const seen=readCache(':seen')||{};
 if(!seen[card.id]&&state.films.length&&yours.length&&!state.feedOpen.has(card.id))top.append(el('span','tag','NEW'));
 if(state.feedOpen.has(card.id)){if(!seen[card.id])cache(':seen',{...seen,[card.id]:true});
 const totals=new Map(films.map(x=>[x.film,x.points]));
 const impact=peersNow().map(t=>[t.displayName,teamFilms(t).reduce((s,n)=>s+(totals.get(n)||0),0)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
 if(impact.length)top.append(el('span','impact','League impact · '+impact.slice(0,10).map(([n,p])=>n+' '+fmtSigned(p)).join(' · ')))}
}
let directory=null,refreshing=false,serial=0;
let manualRefreshPending=false,refreshFeedback='';
async function checkForUpdates(){
 if(refreshing){
  refreshFeedback='A check is already in progress.';
  pulse();
  return;
 }
 const previous=state.data.checkedAt;
 manualRefreshPending=true;
 refreshFeedback='Checking for a newer published update…';
 pulse();
 const success=await refreshData(true);
 manualRefreshPending=false;
 refreshFeedback=!success?'Could not check for updates. Try again shortly.':state.data.checkedAt===previous?'No newer standings published here yet. Vulture may be ahead.':'Latest published data loaded.';
 pulse();
}
async function getData(name,version){
 const res=await fetch('data/'+name+'?v='+encodeURIComponent(version),{cache:'no-cache',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error(name);
 return name.endsWith('.gz')?new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json():res.json()
}
async function allTeams(){
 if(!directory)directory=getData('teams.json.gz',state.data.checkedAt).catch(e=>{directory=null;throw e});
 return directory
}
async function loadLeague(name){
 const id=++serial;if(!name){state.rows=[];return}
 let rows;
 try{const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(name));
 rows=await getData('leagues/'+new Uint8Array(hash)[0].toString(16).padStart(2,'0')+'.json',state.data.checkedAt)}
 catch{rows=await allTeams()}
 if(id!==serial||activeLeague()!==name)return;
 state.rows=rows.filter(r=>(r.leagueName||'').trim()===name);
 cache(':league',{name,rows:state.rows.slice(0,500),count:state.rows.length,time:state.data.checkedAt});
 if(state.team){const match=state.rows.find(r=>sameTeam(r,state.team));if(match){state.team=teamSummary(match);save()}}
}
function installScores(data){
 state.data=data;calculations.clear();$('#vultureDate').textContent=data.leaderboardUpdated||'Unknown';$('#checked').textContent=timestamp(data.checkedAt);
 const select=$('#filmSelect');select.length=1;for(const f of Object.keys(data.scores).sort((a,b)=>a.localeCompare(b))){const o=el('option','',f);o.value=f;select.append(o)}
}
async function refreshData(force=false){
 if(refreshing)return;refreshing=true;
 try{
 const version=await getData('version.json',Date.now()).catch(()=>({generated:Date.now()}));
 const verKey=version.dataVersion||version.generated;
 if(state.data&&Date.parse(version.checked)<Date.parse(state.data.checkedAt))throw Error('Older snapshot');
 if(!force&&state.version===verKey&&!state.partial&&!state.leagueFailed){if(state.data){state.data.checkedAt=version.checked||state.data.checkedAt;$('#checked').textContent=timestamp(state.data.checkedAt)}pulse();return}
 const data=await getData('scores.json',version.checked||verKey);
 if(version.checked && Date.parse(data.checkedAt)!==Date.parse(version.checked))throw Error('Snapshot changed during refresh');
 if(!data.scores||Date.parse(data.checkedAt)<Date.parse(state.data?.checkedAt))throw Error();
 state.cached=false;installScores(data);cache(':scores',data);directory=null;state.rows=[];state.compared=null;
 state.mystic=null;state.mysticIndex=null;
 state.leagueFailed=false;const league=loadLeague(activeLeague()).catch(()=>{state.leagueFailed=true});
 const paths=['critics','baseline','boxoffice','future_awards','rating_snapshots','ledger','history','forecast_history'];
 const details=Promise.allSettled(paths.map(n=>getData(n+'.json',verKey)));
 state.ledger=null;state.baseline=null;state.boxoffice=null;state.critics=[];state.future=[];state.futureErrors=[];
 historyRows.length=0;forecastHistoryRows.length=0;
 await league;
 render();
 const results=await details;
 const [cc,base,box,aw,ratings,ledger,history,fhistory]=results.map(r=>r.value);
 state.critics=cc||[];state.baseline=base;state.boxoffice=box;state.future=[...(aw?.events||[]),...(ratings?.events||[])];state.futureErrors=aw?.errors||[];state.ledger=ledger;
 historyRows.splice(0,historyRows.length,...(history||[]));
 forecastHistoryRows.splice(0,forecastHistoryRows.length,...(fhistory||history||[]).filter(x=>x?.forecast));
 calculations.clear();
 state.partial=results.some(r=>r.status==='rejected');if(!state.partial&&!state.leagueFailed)state.version=verKey;
 $('#searchStatus').textContent='Search by team name or mini-league.';render();
 if(location.hash==='#feed'&&!state.arrived){state.arrived=true;$('#updates').scrollIntoView()}
 const token=data.checkedAt;
 const forecast=async()=>{try{const m=await getData('mystic-ball-predictions.json',verKey);
 if(token!==state.data.checkedAt)return;
 if(Object.entries(data.scores).some(([f,n])=>m.films?.[f]?.currentOfficialPoints!==n))throw Error();
 state.mystic=m;state.mysticIndex=MysticBall.indexPredictions(m);$('#mysticUpdated').textContent=date(m.lastUpdated);renderMysticLineup();renderLeague();renderStats();overview()
 }catch{if(token!==state.data.checkedAt)return;state.version=null;$('#mysticUpdated').textContent='Forecast awaiting refresh'}};
 if(window.requestIdleCallback)requestIdleCallback(forecast,{timeout:1500});else setTimeout(forecast,50)
 if(!manualRefreshPending&&refreshFeedback){refreshFeedback='';pulse()}
 return true;
 }catch(e){state.version=null;if(state.data)pulse();$('#searchStatus').textContent='Refresh failed. Try again shortly.';$('#pulse').prepend(el('p','late','Unable to refresh. Showing the last available data.'))}finally{refreshing=false}
}
function boot(){
 const alerts=$('#notificationSettings');$('.maincol').append(alerts);
 $('.updates').after($('#stats'));
 const saved=readCache('')||{};state.films=saved.films||[];state.team=saved.team||null;$('#leagueInput').value=saved.league||'';
 const shared=new URLSearchParams(location.search).get('league');
 if(shared&&shared!==activeLeague()){$('#teamSearch').value=shared;state.editing=true}
 const data=readCache(':scores'),league=readCache(':league');
 if(data?.scores&&state.films.length){installScores(data);state.cached=true;if(league?.name===activeLeague()&&league.time===data.checkedAt&&league.count===league.rows.length)state.rows=league.rows;render()}
 const sampleBtn=$('#sampleTeamBtn');
 if(sampleBtn)sampleBtn.onclick=async()=>{
  sampleBtn.disabled=true;sampleBtn.textContent='Loading sample…';
  try{
   const list=await allTeams();
   const scores=state.data?.scores||{};
   const valid=t=>{const f=teamFilms(t);return f.length===8&&f.every(x=>scores[x]!==undefined)};
   const pick=list.find(t=>(t.leagueName||'').trim()&&valid(t))||list.find(valid);
   if(!pick)throw Error();
   state.rows=list;location.hash='home';state.team=teamSummary(pick);state.films=teamFilms(pick);state.editing=false;state.compared=null;state.shown=10;$('#leagueInput').value=pick.leagueName||'';$('#results').replaceChildren();$('#searchStatus').textContent='Sample team loaded. Search above anytime to switch to your own team.';save();render();$('#dashboard').scrollIntoView({behavior:'smooth',block:'start'});
  }catch{$('#searchStatus').textContent='Could not load a sample team. Try searching above.'}
  finally{sampleBtn.disabled=false;sampleBtn.textContent='Preview a sample team ↗'}
 };
 refreshData().then(()=>{if(shared&&shared!==activeLeague()&&state.data)findTeams()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshData()});
 setInterval(()=>{if(!document.hidden)refreshData()},300000);
}
function scenarios(ranked,index,meta){
 if(index<0||ranked.length<2||ranked.length>150)return;
 const rosters=ranked.map(x=>teamFilms(x.peer));
 const mine=ranked[index],other=ranked[index===0?1:0],gap=other.currentOfficial-mine.currentOfficial;
 let unmappedCount=0;
 for(const names of rosters)for(const n of names)if(!filmPred(n))unmappedCount++;
 let seed=1743,wins=0,ties=0;
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<500;i++){
 const rawU=new Map(),bpFilms=[];
 for(const names of rosters)for(const n of names){
  if(!rawU.has(n)){const p=filmPred(n);const u=random()+random()-1;rawU.set(n,u);if(p?.awardsGroup==='oscars-bp')bpFilms.push(n)}
 }
 const bpMean=bpFilms.length>1?bpFilms.reduce((s,n)=>s+rawU.get(n),0)/bpFilms.length:0;
 const draws=new Map();
 const values=rosters.map((names,j)=>names.reduce((sum,n)=>{
 if(!draws.has(n)){const p=filmPred(n);if(!p){draws.set(n,0)}else{let u=rawU.get(n);if(p.awardsGroup==='oscars-bp'&&bpFilms.length>1)u=Math.max(-1,Math.min(1,u-0.45*bpMean));
 draws.set(n,p.projectedRemainingPoints+u*(u>0?p.ceiling-p.projectedFinalPoints:p.projectedFinalPoints-p.floor))}}
 return sum+draws.get(n)},ranked[j].currentOfficial));
 const best=Math.max(...values);if(values[index]===best){if(values.filter(v=>v===best).length===1)wins++;else ties++}
 }
 const pct=(wins/5).toLocaleString('en-GB');
 const strip=el('div','sim-strip');
 const head=el('div','sim-strip-head');
 head.append(el('strong','',`First outright in ${pct}% of simulations`),el('span','sim-strip-sub',`${wins}/500 wins${ties?` · ${ties} joint`:''}`));
 const bar=el('div','sim-bar');const fill=el('span','sim-bar-fill');fill.style.width=`${Math.max(2,wins/5)}%`;bar.append(fill);
 strip.append(head,bar);
 const d=el('details','history');d.append(el('summary','',activeLeague()+' · Simulation details & rival watch'));
 d.append(el('p','help','500 simulated finishes using each film’s range. Shared films get the same result; competing Best Picture contenders are lightly coupled so rivals cannot all hit their ceilings at once. This measures the model’s assumptions, not real-world odds.'+(unmappedCount?` (${unmappedCount} unmapped title slot${unmappedCount===1?'':'s'} held at +0 remaining.)`:'')));
 const rivals=teamFilms(other.peer).filter(f=>!state.films.includes(f)&&filmPred(f)).sort((a,b)=>filmPred(b).projectedRemainingPoints-filmPred(a).projectedRemainingPoints);
 d.append(el('p','help',gap>=0?'You need to outscore '+other.peer.displayName+' by '+fmtPts(gap+1)+' to finish above them.':other.peer.displayName+' needs to outscore you by '+fmtPts(1-gap)+' to pass you.'));
 for(const f of rivals.slice(0,3))d.append(el('p','help',f+' · '+fmtPts(filmPred(f).projectedRemainingPoints)+' projected for your rival'));
 const prev=forecastHistoryRows.slice(0,-1).reverse().find(h=>totalAt(state.films,h.forecast)!==null&&totalAt(state.films,h.forecast)!==mine.projectedFinal);
 if(prev){d.append(el('strong','','Forecast changes since '+date(prev.time)));for(const f of state.films){const diff=filmPred(f).projectedFinalPoints-prev.forecast[f];if(diff)d.append(el('p','help',f+' '+fmtSigned(diff)+' pts'))}}
 d.id='simulations';
 meta.prepend(strip,d);scenarioControls(ranked,rosters,index,meta)
}
