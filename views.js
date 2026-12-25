'use strict';
const tabs={home:'Home',picks:'Films',standings:'League',news:'Updates',forecast:'Mystic'};
function action(label,fn){
 const b=el('button','pp-action',label);
 b.onclick=fn;
 return b;
}
function pair(name,value){
 const line=el('div','pp-row');
 line.append(el('span','',name),el('strong','',value));
 return line;
}
function panel(label){
 const d=el('details','history');
 d.append(el('summary','',label));
 return d;
}
function showPage(){
 dismissReason();
 const hash=location.hash.slice(1);
 const view=Object.hasOwn(tabs,hash)?hash:({feed:'news',updates:'news',leagueOverview:'standings',stats:'picks',films:'picks',notificationSettings:'news'}[hash]||'home');
 document.body.dataset.view=view;
 for(const a of document.querySelectorAll('#dock a'))a.setAttribute('aria-current',a.hash==='#'+view?'page':'false');
 state.leagueMode=view==='forecast'?'mystic':'official';
 state.compareMode=state.leagueMode;
 state.compared=null;
 if(state.data){
  renderLeague();
  renderFeed();
  renderStats();
  overview();
 }
 window.scrollTo(0,0);
 if(hash==='notificationSettings')$('#notificationSettings').scrollIntoView()
}
function setupViews(){
 const dock=el('nav');dock.id='dock';dock.setAttribute('aria-label','Main');
 for(const [id,label] of Object.entries(tabs)){
  const a=el('a','',label);a.href='#'+id;dock.append(a);
 }
 document.body.append(dock);
 const settings=el('dialog');
 settings.id='teamMenu';
 settings.setAttribute('aria-labelledby','menuHeading');
 const trigger=action('Teams & settings  ⌄',()=>{
  dismissReason();
  const r=trigger.getBoundingClientRect();
  settings.style.setProperty('--edge',Math.max(12,innerWidth-r.right)+'px');
  settings.style.setProperty('--below',r.bottom+6+'px');
  settings.showModal();
 });
 trigger.id='preferences';
 trigger.setAttribute('aria-haspopup','dialog');
 $('header').append(trigger);
 document.body.append(settings);
 const head=el('div','menu-head');
 const heading=el('h2','','Teams & settings');
 heading.id='menuHeading';
 const close=action('×',()=>settings.close());
 close.setAttribute('aria-label','Close settings');
 head.append(heading,close);
 const handle=el('div','sheet-handle');
 handle.setAttribute('aria-hidden','true');
 settings.append(handle);
 let start;
 function dismiss(){
  if(settings.classList.contains('closing'))return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){settings.close();return}
  settings.classList.add('closing');
  setTimeout(()=>{settings.close();settings.classList.remove('closing');settings.style.translate=''},150);
 }
 close.onclick=dismiss;
 settings.oncancel=e=>{e.preventDefault();dismiss()};
 function drag(e){
  if(!matchMedia('(max-width:600px)').matches||e.target.closest('button'))return;
  start=e.clientY;
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 for(const area of [handle,head]){
  area.onpointerdown=drag;
  area.onpointermove=e=>{
   if(start!==undefined)settings.style.translate='0 '+Math.max(0,e.clientY-start)+'px';
  };
  area.onpointerup=area.onpointercancel=e=>{
   if(e.type==='pointerup'&&e.clientY-start>65)dismiss();
   start=undefined;
   if(!settings.classList.contains('closing'))settings.style.translate='';
  };
 }
 settings.addEventListener('click',event=>{
  if(event.target===settings){
   const r=settings.getBoundingClientRect();
   if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismiss();
  }
 });
 const profiles=el('div');profiles.id='profiles';
 profiles.addEventListener('click',e=>{
  if(e.target.closest('button')&&e.target.textContent!=='Forget')settings.close()
 },true);
 document.body.classList.toggle('night',!!readCache(':night'));
 const theme=action('Dark mode',()=>{
  const enabled=document.body.classList.toggle('night');
  cache(':night',enabled);
  theme.setAttribute('aria-checked',String(enabled));
 });
 theme.setAttribute('role','switch');
 theme.setAttribute('aria-checked',String(document.body.classList.contains('night')));
 const reset=$('#clearTeam');
 reset.textContent='Start again';
 reset.addEventListener('click',()=>settings.close());
 const links=el('div','menu-options');
 links.append(theme,$('.rules').cloneNode(true));
 if(window.Notification?.permission==='granted'&&navigator.serviceWorker){
  links.append(action('Test device notification',async()=>{
   const registration=await navigator.serviceWorker.getRegistration();
   if(registration)await registration.showNotification('Picture Points',{body:'This device can display score alerts.'});
   else settings.querySelector('.menu-message').textContent='Enable alerts in Updates first.';
  }))
 }
 const icons={
  theme:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  external:'M14 4H20V10M20 4L10 14M10 5H4V20H19V14',
  reset:'M4 11a8 8 0 1 1 2 7M4 4V11H11',
  install:'M12 3V16M7 11L12 16L17 11M4 16V21H20V16',
  bell:'M5 17H19L17 14V9A5 5 0 0 0 7 9V14ZM10 20H14',
  team:'M4 20V16L16 4L20 8L8 20ZM13 7L17 11'
 };
 function icon(node,id){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[id]);
  svg.append(path);node.prepend(svg)
 }
 icon(theme,'theme');icon(links.querySelector('a'),'external');icon(reset,'reset');
 if(links.children.length>2)icon(links.lastElementChild,'bell');
 profiles.decorate=node=>icon(node,'team');
 settings.append(head,profiles,links,el('p','menu-message'),reset);
 window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();
  const b=action('Install Picture Points',()=>{e.prompt();b.remove()});
  icon(b,'install');links.append(b)
 });
 if(/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone)links.append(el('p','help','In Safari choose Share, then Add to Home Screen.'));
 window.addEventListener('hashchange',showPage);
 showPage();
}
function savedTeams(){
 const list=readCache(':profiles')||[];
 const root=$('#profiles');root.replaceChildren();
 if(state.team&&!list.some(t=>sameTeam(t,state.team))){
  list.push(state.team);cache(':profiles',list)
 }
 const current=el('div','menu-current');
 current.append(el('strong','',state.team?.displayName||'My films'),el('span','',activeLeague()||'Independent'));
 root.append(current);
 for(const t of list){
  if(sameTeam(t,state.team))continue;
  const line=el('div','pp-row');
  line.append(action(t.displayName+' · '+(t.leagueName||'Independent'),async()=>{
   state.team=t;state.films=teamFilms(t);state.rows=[];state.editing=false;
   $('#leagueInput').value=t.leagueName||'';state.compared=null;
   save();location.hash='home';render();
   try{await loadLeague(activeLeague())}catch{state.leagueFailed=true}
   render()
  }));
  if(!sameTeam(t,state.team))line.append(action('Forget',()=>{cache(':profiles',list.filter(x=>x!==t));savedTeams()}));
  root.append(line)
 }
 root.append(action('Edit or switch team',()=>$('#editSetup').click()));root.decorate(root.lastElementChild)
}
function overview(){
 const root=$('#overview');root.replaceChildren();
 if(!state.films.length)return;
 savedTeams();
 const peers=peersNow(), name=activeLeague();
 $('#forecastName').textContent=name||'Your forecast';
 $('#forecastName').hidden=!!name;
 if(name)$('#mysticLeagueMeta').before($('#mysticLineup'));
 else $('#forecastName').after($('#mysticLineup'));
 if(name){
  const previous=totalAt(state.films,state.previous);
  const current=totalAt(state.films,state.data.scores);
  if(previous!==null&&current!==null&&previous!==current)root.append(el('strong','place',fmtSigned(current-previous)+' pts since your last visit'));
  root.append(el('h3','','Standings'));
  for(const r of peers.slice(0,5)){
   const rank=peers.findIndex(x=>x.score===r.score)+1;
   const line=el('div','home-standing'+(sameTeam(r,state.team)?' selected':''));
   line.append(el('span','','#'+rank),el('span','',r.displayName),el('strong','',fmtPts(r.score)));
   root.append(line)
  }
  root.append(action('View league →',()=>location.hash='standings'))
 }
 const last=historyRows.filter(h=>Date.parse(h.time)<=Date.now()-604800000).at(-1)||historyRows[0];
 const gains=$('#gains');gains.replaceChildren();
 const honours=$('#honours');honours.replaceChildren();
 if(!last)return;
 const scores=state.data.scores;
 const changes=Object.keys(scores).filter(f=>Number.isFinite(last.scores[f])).map(f=>[f,scores[f]-last.scores[f]]).sort((a,b)=>b[1]-a[1]);
 const mine=changes.filter(([f])=>state.films.includes(f)&&scores[f]!==last.scores[f]);
 const since='Since '+date(last.time);
 root.append(el('h3','',since+' · '+fmtSigned(mine.reduce((s,x)=>s+x[1],0))+' pts'));
 for(const [f,n] of mine.slice(0,3))root.append(pair(f,fmtSigned(n)));
 root.append(action('All updates →',()=>location.hash='news'));
 const nextEvent=(state.ledger?.coverage||[]).filter(e=>e.date>=new Date().toISOString().slice(0,10)&&!e.status.startsWith('available')).sort((a,b)=>a.date.localeCompare(b.date))[0];
 if(nextEvent){
  const days=Math.ceil((Date.parse(nextEvent.date)-Date.now())/86400000);
  const when=days>1?'in '+days+' days':days===1?'tomorrow':'today';
  root.append(el('h3','','Up next'),pair(nextEvent.name,date(nextEvent.date).replace(/ [0-9]{4}$/,'')+' · '+when),action('Full schedule →',()=>location.hash='news'));
 }
 const review=panel('Your week · '+since);
 for(const [f,n] of mine)review.append(pair(f,fmtSigned(n)));
 if(!mine.length)review.append(el('p','help','No changes recorded for your picks.'));
 const leaders=panel('Biggest gains · '+since);
 for(const [f,n] of changes.filter(x=>x[1]>0).slice(0,10))leaders.append(pair((state.films.includes(f)?'✳ ':'')+f,fmtSigned(n)));
 gains.append(review,leaders);
 if(!peers.length)return;
 const records=panel(name+' · Season honours so far');
 const picks=[...new Set(peers.flatMap(teamFilms))].filter(f=>Number.isFinite(scores[f])).sort((a,b)=>scores[b]-scores[a]);
 if(picks.length)records.append(pair('Highest-scoring pick · '+picks[0],fmtPts(scores[picks[0]])));
 let best=0,winner='';
 for(const t of peers){
  const films=teamFilms(t);
  const old=totalAt(films,last.scores);
  if(old!==null&&t.score-old>best){best=t.score-old;winner=t.displayName}
 }
 if(best)records.append(pair('Top gain since '+date(last.time)+' · '+winner,fmtSigned(best)));
 records.append(el('p','help','Based on current line-ups.'),action('Share weekly edition',()=>edition(name,peers,since,winner,best)));
 honours.append(records);
}
async function edition(name,peers,since,winner,best){
 const canvas=document.createElement('canvas');
 canvas.width=1080;canvas.height=540+Math.min(10,peers.length)*82;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#f8f7ef';ctx.fillRect(0,0,1080,canvas.height);
 ctx.fillStyle='#214d3d';
 function line(value,y,font='bold 36px Arial',x=64,width=950){
  ctx.font=font;ctx.fillText(value,x,y,width)
 }
 line('✳  MFL LEADERBOARD   /   '+timestamp(state.data.checkedAt),85,'bold 28px Arial');
 line(name+' Weekly',208,'bold 86px Georgia');
 line(peers[0].displayName+' leads on '+fmtPts(peers[0].score),288,'bold 44px Georgia');
 peers.slice(0,10).forEach((r,i)=>{
  line('#'+(peers.findIndex(x=>x.score===r.score)+1)+'   '+r.displayName,390+i*82,'36px Arial',64,670);
  ctx.textAlign='right';line(fmtPts(r.score),390+i*82,'bold 36px Arial',1016,246);ctx.textAlign='left'
 });
 line(since+(winner?'   /   Biggest gain · '+winner+' +'+best:''),canvas.height-112);
 const url=new URL('./',location.href);url.searchParams.set('league',name);
 line(url.host+url.pathname,canvas.height-50,'26px Arial');
 const blob=await new Promise(resolve=>canvas.toBlob(resolve));
 const file=new File([blob],'mfl-weekly.png',{type:'image/png'});
 if(navigator.canShare?.({files:[file]})){
  try{await navigator.share({files:[file],text:url.href});return}catch(e){if(e.name==='AbortError')return}
 }
 const a=el('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function scenarioControls(ranked,rosters,index,meta){
 const d=panel(activeLeague()+' · Try another outcome');
 const select=el('select');select.setAttribute('aria-label','Film for scenario');
 for(const name of [...new Set(rosters.flat())].sort())select.add(new Option(name,name));
 const results=el('div');
 const inputs=['Remaining domestic gross ($m)','Remaining awards points'].map(label=>{
  const wrap=el('label','pp-input',label);
  const field=el('input');field.type='number';field.min='0';field.max='5000';
  wrap.append(field);d.append(wrap);field.oninput=update;return field
 });
 d.prepend(select);d.prepend(d.querySelector('summary'));
 function update(){
  results.replaceChildren();
  const f=select.value,p=filmPred(f);
  const delta=inputs.reduce((s,x)=>s+Math.round(Math.min(5000,Math.max(0,Number(x.value)))),0)-p.projectedRemainingBoxOffice-p.projectedRemainingAwards;
  const rows=ranked.map((t,i)=>({name:t.peer.displayName,points:t.projectedFinal+(rosters[i].includes(f)?delta:0),mine:i===index})).sort((a,b)=>b.points-a.points);
  for(const [i,r] of rows.entries())if(i<10||r.mine)results.append(pair('#'+(rows.findIndex(t=>t.points===r.points)+1)+' '+r.name,fmtPts(r.points)))
 }
 function reset(){
  const p=filmPred(select.value);
  inputs[0].value=p.projectedRemainingBoxOffice;inputs[0].disabled=!p.eligibleForBoxOffice;
  inputs[1].value=p.projectedRemainingAwards;update()
 }
 select.onchange=reset;reset();
 d.append(action('Reset to forecast',reset),results);
 meta.append(d);
 const old=forecastHistoryRows.filter(h=>Date.parse(h.time)<=Date.now()-604800000).at(-1);
 if(!old)return;
 const then=totalAt(state.films,old.forecast);
 if(then===null)return;
 const movement=panel('Forecast movement · '+fmtSigned(ranked[index].projectedFinal-then)+' since '+date(old.time));
 const settled=[];
 for(const f of state.films){
  const pred=filmPred(f);
  movement.append(pair(f,fmtSigned(pred.projectedFinalPoints-old.forecast[f])));
  if(pred.projectedRemainingPoints===0)settled.push(Math.abs(old.forecast[f]-pred.currentOfficialPoints))
 }
 movement.append(el('p','help',settled.length?'Mean absolute error for '+settled.length+' picks with no projected upside left · '+fmtPts(Math.round(settled.reduce((a,b)=>a+b)/settled.length)):'Accuracy will appear once picks have no projected upside left.'));
 meta.append(movement)
}
function calendarDownload(events){
 const entries=events.map(e=>{
  const day=e.date.replaceAll('-','');
  const label=e.name.replace(/[\r\n]/g,' ').replace(/[,;]/g,' ');
  return ['BEGIN:VEVENT','UID:'+day+'-'+encodeURIComponent(label)+'@picturepoints','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART;VALUE=DATE:'+day,'SUMMARY:MFL · '+label,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+label,'TRIGGER:-PT12H','END:VALARM','END:VEVENT'].join('\r\n')
 });
 const data=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Picture Points//MFL//EN',...entries,'END:VCALENDAR',''].join('\r\n');
 const a=el('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/calendar'}));a.download='mfl-calendar.ics';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
