'use strict';
// Share the same snapshot and tied positions shown in the league table.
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
function shareStatus(message,blob){
 const box=$('#shareStatus');box.hidden=false;box.replaceChildren(document.createTextNode(message));
 if(blob){const link=el('a','share-download','Download image');link.href=URL.createObjectURL(blob);link.download='picture-points-league.png';link.onclick=()=>setTimeout(()=>URL.revokeObjectURL(link.href),60000);box.append(document.createTextNode(' '),link)}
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
function closeShareMenu(){const menu=$('#shareMenu');menu.hidden=true;$('#shareLeague').setAttribute('aria-expanded','false')}
$('#shareLeague').onclick=()=>{const menu=$('#shareMenu');menu.hidden=!menu.hidden;$('#shareLeague').setAttribute('aria-expanded',String(!menu.hidden))};
document.addEventListener('click',e=>{if(!e.target.closest('.share-wrap'))closeShareMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#shareMenu').hidden){closeShareMenu();$('#shareLeague').focus()}});
$('#shareText').onclick=async()=>{
 closeShareMenu();const data=leagueShareData(),text=leagueShareText(data);
 try{if(navigator.share){await navigator.share({title:`${data.name} | Picture Points`,text});shareStatus('Share opened.');return}
  await navigator.clipboard.writeText(text);shareStatus('League standings copied to clipboard.');
 }catch(e){if(e.name==='AbortError')return;try{await navigator.clipboard.writeText(text);shareStatus('League standings copied to clipboard.')}catch{shareStatus('Sharing is unavailable in this browser.')}}
};
$('#shareImage').onclick=async()=>{
 closeShareMenu();shareStatus('Preparing your league image…');
 let blob;try{blob=await leagueImage(leagueShareData())}catch{shareStatus('The image could not be created. Please try again.');return}
 const data=leagueShareData(),file=new File([blob],'picture-points-league.png',{type:'image/png'});
 let shared=false,cancelled=false;
 // Start the clipboard request before Web Share consumes the user gesture.
 let copying=Promise.resolve(false);
 try{if(navigator.clipboard?.write&&typeof ClipboardItem!=='undefined')copying=navigator.clipboard.write([new ClipboardItem({'image/png':blob})]).then(()=>true,()=>false)}catch{}
 try{if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({title:`${data.name} | Picture Points`,text:`MFL ${data.projected?'projected ':''}leaderboard as of ${data.asOf}`,url:data.url,files:[file]});shared=true}}catch(e){if(e.name==='AbortError')cancelled=true}
 const copied=await copying;
 let message=shared?(copied?'Image shared and copied to clipboard.':'Share opened.'):copied?'Image copied to clipboard.':cancelled?'Share cancelled.':'Your browser could not open image sharing or copy the image.';
 if(data.teams.length>100)message+=' The image shows the top 100 teams.';
 shareStatus(message,blob);
};
