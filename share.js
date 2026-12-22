'use strict';
// Share the same snapshot and tied positions shown in the league table,
// plus before/after weekly recap cards, season line graphs, animated MP4/GIF exports,
// and an in-page preview modal with timeframe and Points/Rank toggles.
let recapTimeframe='week';
let previewState=null;
function leagueShareData(){
 const name=($('#leagueInput').value||state.team?.leagueName||'').trim();
 const peers=leaguePeers(name);
 const link=new URL('./',location.href);link.searchParams.set('league',name);
 if(state.leagueMode==='mystic'&&state.mystic){
 const rows=MysticBall.rankMiniLeague(peers,state.data.scores,state.mystic,teamFilms);
 return {name,projected:true,url:link.href,asOf:date(state.mystic.lastUpdated),teams:rows.map(x=>({rank:x.projectedRank,name:x.peer.displayName,score:x.projectedFinal,mine:sameTeam(x.peer,state.team)}))}
 }
 return {name,asOf:date(state.data?.leaderboardUpdated),url:link.href,
  teams:peers.map(r=>({rank:peers.findIndex(p=>p.score===r.score)+1,name:r.displayName||'Unnamed team',score:r.score,mine:sameTeam(r,state.team)}))};
}
function leagueShareText(data){
 return [`${data.name} | Picture Points`,`MFL ${data.projected?'projected ':''}leaderboard as of ${data.asOf}`,'',...data.teams.map(t=>`#${t.rank} ${t.name}${t.mine?' (you)':''}: ${Number(t.score).toLocaleString('en-GB')} pts`),'',data.url].join('\n');
}
function shareStatus(message,blob,filename='picture-points-league.png',label='Download image'){
 const box=$('#shareStatus');box.hidden=false;box.replaceChildren(document.createTextNode(message));
 if(blob){const link=el('a','share-download',label);link.href=URL.createObjectURL(blob);link.download=filename;link.onclick=()=>setTimeout(()=>URL.revokeObjectURL(link.href),60000);box.append(document.createTextNode(' '),link)}
}
function currentRecapData(timeframe=recapTimeframe){
 if(typeof PictureRecap==='undefined'||state.leagueMode==='mystic')return null;
 const name=($('#leagueInput').value||state.team?.leagueName||'').trim();
 const peers=leaguePeers(name);if(!peers.length)return null;
 const link=new URL('./',location.href);link.searchParams.set('league',name);
 const snaps=typeof currentSnapshots==='function'?currentSnapshots():PictureRecap.compactSnapshots(typeof historyRows!=='undefined'?historyRows:[],state.data?.scores,state.data?.leaderboardUpdated,state.data?.checkedAt);
 return PictureRecap.weeklyRecapData(peers,snaps,state.team,teamFilms,name,link.href,{timeframe});
}
function currentSeasonSeries(){
 if(typeof PictureRecap==='undefined')return null;
 const name=($('#leagueInput').value||state.team?.leagueName||'').trim();
 const peers=leaguePeers(name);if(!peers.length)return null;
 const link=new URL('./',location.href);link.searchParams.set('league',name);
 const snaps=typeof currentSnapshots==='function'?currentSnapshots():PictureRecap.compactSnapshots(typeof historyRows!=='undefined'?historyRows:[],state.data?.scores,state.data?.leaderboardUpdated,state.data?.checkedAt);
 return PictureRecap.seasonSeriesData(peers,snaps,state.team,teamFilms,name,link.href,10);
}
function leagueImage(data){
 return new Promise((resolve,reject)=>{
  try{
   // Keep large images within common mobile canvas limits and say when truncated.
   const teams=data.teams.slice(0,100),rowHeight=76,canvas=document.createElement('canvas');
   canvas.width=1080;canvas.height=320+teams.length*rowHeight+150;
   const c=canvas.getContext('2d');if(!c)throw Error('Canvas unavailable');
   c.fillStyle='#f7f6ed';c.fillRect(0,0,canvas.width,canvas.height);
   c.fillStyle='#284e3c';c.font='bold 29px sans-serif';c.fillText('✳  PICTURE POINTS',60,65);
   c.fillStyle='#728072';c.font='bold 24px sans-serif';c.fillText('YOUR MINI-LEAGUE',60,130);
   c.fillStyle='#1b2520';c.font='bold 59px Georgia, serif';c.fillText(data.name,60,204,960);
   c.fillStyle='#667169';c.font='28px sans-serif';c.fillText(`MFL ${data.projected?'projected ':''}leaderboard as of ${data.asOf}`,60,254);
   teams.forEach((t,i)=>{const y=310+i*rowHeight;if(t.mine){c.fillStyle='#eaf2e2';c.fillRect(50,y-40,980,rowHeight)}
    c.fillStyle='#1b2520';c.font='30px sans-serif';c.textAlign='left';c.fillText(`#${t.rank}`,70,y+8,100);
    c.fillText(t.name+(t.mine?' · You':''),185,y+8,560);c.font='bold 30px sans-serif';c.textAlign='right';c.fillText(`${Number(t.score).toLocaleString('en-GB')} pts`,1008,y+8);c.textAlign='left';
    c.strokeStyle='#dbe0d7';c.beginPath();c.moveTo(60,y+35);c.lineTo(1020,y+35);c.stroke();});
   const foot=330+teams.length*rowHeight;c.fillStyle='#667169';c.font='24px sans-serif';
   if(data.teams.length>teams.length)c.fillText(`Showing the top ${teams.length} of ${data.teams.length} teams`,60,foot);
   c.fillText(decodeURI(data.url),60,foot+45,960);
   canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image could not be created')),'image/png');
  }catch(e){reject(e)}
 });
}
function recapImage(recap){
 return new Promise((resolve,reject)=>{
  try{
   const count=Math.min(recap.teams.length,10);
   const hasSummary=!!(recap.teams.find(x=>x.mine)&&recap.hasHistory);
   const hasCallout=!!(recap.hasHistory&&(recap.topRiser||recap.topScorer));
   const canvas=document.createElement('canvas');
   canvas.width=1080;canvas.height=330+(hasSummary?92:0)+(hasCallout?52:0)+count*84+100;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
   PictureRecap.drawRecapFrame(ctx,canvas.width,canvas.height,recap,1);
   canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image could not be created')),'image/png');
  }catch(e){reject(e)}
 });
}
function seasonChartImage(series,mode){
 return new Promise((resolve,reject)=>{
  try{
   const canvas=document.createElement('canvas');
   canvas.width=1080;canvas.height=760;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
   PictureRecap.drawSeasonChartFrame(ctx,canvas.width,canvas.height,series,mode,1,false);
   canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image could not be created')),'image/png');
  }catch(e){reject(e)}
 });
}
async function shareOrCopyFile(blob,filename,mime,title,text,url){
 const file=new File([blob],filename,{type:mime});
 let shared=false,cancelled=false;
 let copying=Promise.resolve(false);
 if(mime==='image/png'){
  try{if(navigator.clipboard?.write&&typeof ClipboardItem!=='undefined')copying=navigator.clipboard.write([new ClipboardItem({'image/png':blob})]).then(()=>true,()=>false)}catch{}
 }
 try{if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({title,text,url,files:[file]});shared=true}}catch(e){if(e.name==='AbortError')cancelled=true}
 const copied=await copying;
 const message=shared?(copied?'Shared and copied to clipboard.':'Share opened.'):copied?'Image copied to clipboard.':cancelled?'Share cancelled.':mime==='image/png'?'Your browser could not open image sharing or copy the image.':'Ready to share or download.';
 return {message,shared,copied,cancelled};
}
function cleanupSharePreview(){
 if(previewState?.objectUrl){URL.revokeObjectURL(previewState.objectUrl);previewState.objectUrl=null}
 previewState=null;
}
function closeSharePreview(){
 const modal=$('#sharePreviewModal');if(!modal)return;
 if(typeof modal.close==='function'&&modal.open){modal.close()}else{modal.hidden=true;cleanupSharePreview()}
}
async function renderSharePreview(kind){
 const modal=$('#sharePreviewModal');if(!modal)return false;
 const body=$('#sharePreviewMedia'),controls=$('#sharePreviewControls'),titleEl=$('#sharePreviewTitle'),msgEl=$('#sharePreviewMsg'),dl=$('#sharePreviewDownload'),go=$('#sharePreviewGo');
 if(typeof modal.showModal==='function'){if(!modal.open)modal.showModal()}else{modal.hidden=false}
 if(previewState?.objectUrl){URL.revokeObjectURL(previewState.objectUrl);previewState.objectUrl=null}
 body.replaceChildren(el('p','help','Rendering preview…'));
 msgEl.textContent='';
 go.disabled=true;dl.hidden=true;
 controls.replaceChildren();

 const isRecap=kind==='recap-png'||kind==='recap-clip';
 const isChart=kind==='chart-png'||kind==='chart-clip';
 titleEl.textContent=kind==='recap-png'?'Standings recap':kind==='recap-clip'?'Animated weekly recap':kind==='chart-png'?'Season line graph':'Animated season graph';

 if(isRecap){
  const grp=el('div','mode-switch');grp.setAttribute('role','group');grp.setAttribute('aria-label','Recap timeframe');
  for(const [id,label] of [['last','Last update'],['week','Last 7 days'],['season','Since start']]){
   const b=el('button','mode-btn'+(recapTimeframe===id?' active':''),label);b.type='button';b.setAttribute('aria-pressed',String(recapTimeframe===id));
   b.onclick=()=>{recapTimeframe=id;renderSharePreview(kind)};
   grp.append(b);
  }
  controls.append(grp);
 }else if(isChart){
  const curMode=typeof chartMode!=='undefined'?chartMode:'points';
  const grp=el('div','mode-switch chart-switch');grp.setAttribute('role','group');grp.setAttribute('aria-label','Chart mode');
  for(const [id,label] of [['points','Points'],['rank','Rank']]){
   const b=el('button','mode-btn'+(curMode===id?' active':''),label);b.type='button';b.setAttribute('aria-pressed',String(curMode===id));
   b.onclick=()=>{if(typeof chartMode!=='undefined')chartMode=id;renderSharePreview(kind)};
   grp.append(b);
  }
  controls.append(grp);
 }

 try{
  let blob,filename,mime,title,text,url,format='PNG';
  if(kind==='recap-png'){
   const data=leagueShareData();
   const recap=currentRecapData(recapTimeframe);
   blob=recap&&recap.hasHistory?await recapImage(recap):await leagueImage(data);
   filename='picture-points-league.png';mime='image/png';
   title=`${data.name} | Picture Points`;
   text=recap&&recap.hasHistory?`MFL ${recap.badgeLabel.toLowerCase()} (${recap.dateRange})`:`MFL ${data.projected?'projected ':''}leaderboard as of ${data.asOf}`;
   url=data.url;
  }else if(kind==='recap-clip'){
   const recap=currentRecapData(recapTimeframe);
   if(!recap||!recap.hasHistory){body.replaceChildren(el('p','help','Switch to Official mode with at least two snapshots to create an animated recap.'));return true}
   const clip=await PictureRecap.renderRecapClip(recap);
   blob=clip.blob;format=clip.format;filename=`picture-points-recap.${clip.ext}`;mime=clip.ext==='mp4'?'video/mp4':'image/gif';
   title=`${recap.name} | ${recap.badgeLabel}`;text=`${recap.name} · ${recap.dateRange}`;url=recap.url;
  }else if(kind==='chart-png'){
   const series=currentSeasonSeries();
   if(!series||series.dates.length<2){body.replaceChildren(el('p','help','At least two leaderboard snapshots are needed for a line graph.'));return true}
   const mode=typeof chartMode!=='undefined'?chartMode:'points';
   blob=await seasonChartImage(series,mode);
   filename=`picture-points-${mode}-history.png`;mime='image/png';
   title=`${series.name} | Season History`;text=`${series.name} · ${series.dateRange}`;url=series.url;
  }else{
   const series=currentSeasonSeries();
   if(!series||series.dates.length<2){body.replaceChildren(el('p','help','At least two leaderboard snapshots are needed for an animated line graph.'));return true}
   const mode=typeof chartMode!=='undefined'?chartMode:'points';
   const clip=await PictureRecap.renderSeasonClip(series,mode);
   blob=clip.blob;format=clip.format;filename=`picture-points-${mode}-history.${clip.ext}`;mime=clip.ext==='mp4'?'video/mp4':'image/gif';
   title=`${series.name} | Season History`;text=`${series.name} · ${series.dateRange}`;url=series.url;
  }
  const objectUrl=URL.createObjectURL(blob);
  previewState={kind,blob,filename,mime,title,text,url,format,objectUrl};
  if(mime.startsWith('video/')){
   const vid=document.createElement('video');
   vid.src=objectUrl;vid.autoplay=true;vid.loop=true;vid.muted=true;vid.playsInline=true;vid.controls=true;vid.className='preview-media';
   body.replaceChildren(vid);
  }else{
   const img=document.createElement('img');
   img.src=objectUrl;img.alt=title;img.className='preview-media';
   body.replaceChildren(img);
  }
  dl.href=objectUrl;dl.download=filename;dl.textContent=`Download ${format}`;dl.hidden=false;
  go.disabled=false;
  msgEl.textContent=`Ready (${format} · ${Math.max(1,Math.round(blob.size/1024))} KB)`;
 }catch{
  body.replaceChildren(el('p','help','Could not create preview. Please try again.'));
 }
 return true;
}
function closeShareMenu(){
 const menu=$('#shareMenu');if(!menu)return;
 if(typeof menu.hidePopover==='function'){try{if(menu.matches?.(':popover-open'))menu.hidePopover()}catch{}}
 else{menu.hidden=true;$('#shareLeague')?.setAttribute?.('aria-expanded','false')}
}
const previewDialog=$('#sharePreviewModal');
if(previewDialog&&typeof previewDialog.addEventListener==='function'){
 previewDialog.addEventListener('close',cleanupSharePreview);
 if(typeof HTMLDialogElement!=='undefined'&&!('closedBy' in HTMLDialogElement.prototype)){
  previewDialog.addEventListener('click',e=>{
   if(e.target!==previewDialog)return;
   const rect=previewDialog.getBoundingClientRect();
   const inside=rect.top<=e.clientY&&e.clientY<=rect.top+rect.height&&rect.left<=e.clientX&&e.clientX<=rect.left+rect.width;
   if(!inside)previewDialog.close();
  });
 }
}
const closePreviewBtn=$('#sharePreviewClose');
if(closePreviewBtn)closePreviewBtn.onclick=closeSharePreview;
const goPreviewBtn=$('#sharePreviewGo');
if(goPreviewBtn)goPreviewBtn.onclick=async()=>{
 if(!previewState)return;
 const s=previewState;
 const {message}=await shareOrCopyFile(s.blob,s.filename,s.mime,s.title,s.text,s.url);
 const msgEl=$('#sharePreviewMsg');if(msgEl)msgEl.textContent=message;
 shareStatus(message,s.blob,s.filename,`Download ${s.format}`);
};
$('#shareText').onclick=async()=>{
 closeShareMenu();const data=leagueShareData(),text=leagueShareText(data);
 try{if(navigator.share){await navigator.share({title:`${data.name} | Picture Points`,text});shareStatus('Share opened.');return}
  await navigator.clipboard.writeText(text);shareStatus('League standings copied to clipboard.');
 }catch(e){if(e.name==='AbortError')return;try{await navigator.clipboard.writeText(text);shareStatus('League standings copied to clipboard.')}catch{shareStatus('Sharing is unavailable in this browser.')}}
};
$('#shareImage').onclick=async()=>{
 closeShareMenu();
 if($('#sharePreviewModal')){await renderSharePreview('recap-png');return}
 shareStatus('Preparing your league image…');
 const data=leagueShareData();
 const recap=currentRecapData();
 let blob;
 try{blob=recap&&recap.hasHistory?await recapImage(recap):await leagueImage(data)}catch{shareStatus('The image could not be created. Please try again.');return}
 const caption=recap&&recap.hasHistory?`MFL weekly recap (${recap.dateRange})`:`MFL ${data.projected?'projected ':''}leaderboard as of ${data.asOf}`;
 const {message}=await shareOrCopyFile(blob,'picture-points-league.png','image/png',`${data.name} | Picture Points`,caption,data.url);
 let finalMsg=message;
 if(data.teams.length>100&&!(recap&&recap.hasHistory))finalMsg+=' The image shows the top 100 teams.';
 else if(recap&&recap.hasHistory&&recap.teams.length>10)finalMsg+=' Showing top 10 teams including yours.';
 shareStatus(finalMsg,blob,'picture-points-league.png','Download image');
};
const recapClipBtn=$('#shareRecapClip');
if(recapClipBtn)recapClipBtn.onclick=async()=>{
 closeShareMenu();
 if($('#sharePreviewModal')){await renderSharePreview('recap-clip');return}
 const recap=currentRecapData();
 if(!recap||!recap.hasHistory){shareStatus('Weekly recap clips unlock once two leaderboard snapshots are available (switch to Official mode).');return}
 shareStatus('Creating animated weekly recap…');
 try{
  const clip=await PictureRecap.renderRecapClip(recap);
  const filename=`picture-points-recap.${clip.ext}`;
  const mime=clip.ext==='mp4'?'video/mp4':'image/gif';
  const {message}=await shareOrCopyFile(clip.blob,filename,mime,`${recap.name} | Weekly Recap`,`${recap.name} · ${recap.dateRange}`,recap.url);
  shareStatus(`${message} (${clip.format})`,clip.blob,filename,`Download ${clip.format}`);
 }catch{shareStatus('The animated recap could not be created. Try Share standings image instead.')}
};
const seasonChartBtn=$('#shareSeasonChart');
if(seasonChartBtn)seasonChartBtn.onclick=async()=>{
 closeShareMenu();
 if($('#sharePreviewModal')){await renderSharePreview('chart-png');return}
 const series=currentSeasonSeries();
 if(!series||series.dates.length<2){shareStatus('At least two leaderboard snapshots are needed for a line graph.');return}
 const mode=typeof chartMode!=='undefined'?chartMode:'points';
 shareStatus('Preparing season line graph…');
 try{
  const blob=await seasonChartImage(series,mode);
  const filename=`picture-points-${mode}-history.png`;
  const {message}=await shareOrCopyFile(blob,filename,'image/png',`${series.name} | Season History`,`${series.name} · ${series.dateRange}`,series.url);
  shareStatus(message,blob,filename,'Download graph');
 }catch{shareStatus('The season graph could not be created. Please try again.')}
};
const seasonClipBtn=$('#shareSeasonClip');
if(seasonClipBtn)seasonClipBtn.onclick=async()=>{
 closeShareMenu();
 if($('#sharePreviewModal')){await renderSharePreview('chart-clip');return}
 const series=currentSeasonSeries();
 if(!series||series.dates.length<2){shareStatus('At least two leaderboard snapshots are needed for an animated line graph.');return}
 const mode=typeof chartMode!=='undefined'?chartMode:'points';
 shareStatus('Creating animated season graph…');
 try{
  const clip=await PictureRecap.renderSeasonClip(series,mode);
  const filename=`picture-points-${mode}-history.${clip.ext}`;
  const mime=clip.ext==='mp4'?'video/mp4':'image/gif';
  const {message}=await shareOrCopyFile(clip.blob,filename,mime,`${series.name} | Season History`,`${series.name} · ${series.dateRange}`,series.url);
  shareStatus(`${message} (${clip.format})`,clip.blob,filename,`Download ${clip.format}`);
 }catch{shareStatus('The animated graph could not be created. Try Season line graph (PNG) instead.')}
};
