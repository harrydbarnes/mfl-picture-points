// Cloudflare Worker: stores opted-in Web Push subscriptions and a small event queue.
const ORIGIN='https://harrydbarnes.github.io';
const MAX_BODY=1024*1024;
const enc=new TextEncoder();
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin'}});
export function validEndpoint(value){
 try { const u=new URL(value); if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||value.length>4096)return false;
  const h=u.hostname.toLowerCase(); return h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com');
 } catch { return false; }
}
export function validateSubscription(body){
 const s=body?.subscription, films=body?.films;
 return !!s && validEndpoint(s.endpoint) && typeof s.keys?.p256dh==='string' && /^[A-Za-z0-9_-]{80,100}$/.test(s.keys.p256dh) && typeof s.keys?.auth==='string' && /^[A-Za-z0-9_-]{20,30}$/.test(s.keys.auth) && Array.isArray(films) && films.length>=1 && films.length<=8 && films.every(f=>typeof f==='string'&&f.length>0&&f.length<=160) && new Set(films).size===films.length && ['instant','weekly'].includes(body.cadence);
}
async function digest(s){const bytes=await crypto.subtle.digest('SHA-256',enc.encode(s));return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function parse(request,max=MAX_BODY){const s=await request.text();if(s.length>max)throw Error('Request too large');return JSON.parse(s)}
function secret(request){const h=request.headers.get('Authorization')||'';return h.startsWith('Bearer ')?h.slice(7):''}
function admin(request,env){const s=secret(request);return !!env.ADMIN_SECRET && s.length>=32 && s===env.ADMIN_SECRET}
async function current(db){const row=await db.prepare('SELECT COALESCE(MAX(seq),0) AS seq FROM events').first();return row.seq||0}
async function requestHandler(request,env){
 const url=new URL(request.url), path=url.pathname, method=request.method, origin=request.headers.get('Origin');
 if(method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, DELETE, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'86400','Vary':'Origin'}});
 if(path==='/health'&&method==='GET'){const ready=await env.DB.prepare("SELECT value FROM metadata WHERE key='initialised'").first();return json({ready:!!ready,version:1})}
 if(path==='/subscription'&&['POST','DELETE'].includes(method)){
  if(origin!==ORIGIN)return json({error:'Origin not allowed'},403);
  const token=secret(request);if(!/^[A-Za-z0-9_-]{43,100}$/.test(token))return json({error:'Invalid subscription token'},400);
  const ip=request.headers.get('CF-Connecting-IP');if(!ip||!env.ADMIN_SECRET)return json({error:'Service unavailable'},503);
  const hour=Math.floor(Date.now()/3600000),bucket=await digest(env.ADMIN_SECRET+'|'+ip+'|'+hour);
  const limit=await env.DB.prepare('INSERT INTO rate_limits(id,hour,count) VALUES(?,?,1) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count').bind(bucket,hour).first();
  if(limit.count>30)return json({error:'Please try again later'},429);
  const id=await digest(token);
  if(method==='DELETE'){await env.DB.prepare('DELETE FROM subscriptions WHERE id=?').bind(id).run();return json({ok:true})}
  const ready=await env.DB.prepare("SELECT value FROM metadata WHERE key='initialised'").first();if(!ready)return json({error:'Notifications are not ready yet'},503);
  const body=await parse(request,12000);if(!validateSubscription(body))return json({error:'Invalid subscription or film selection'},400);
  const existing=await env.DB.prepare('SELECT id FROM subscriptions WHERE id=?').bind(id).first();
  const sub={endpoint:body.subscription.endpoint,keys:{p256dh:body.subscription.keys.p256dh,auth:body.subscription.keys.auth}};
  if(existing)await env.DB.prepare('UPDATE subscriptions SET subscription_json=?,films_json=?,cadence=? WHERE id=?').bind(JSON.stringify(sub),JSON.stringify(body.films),body.cadence,id).run();
  else await env.DB.prepare('INSERT INTO subscriptions(id,token_hash,subscription_json,films_json,cadence,cursor,created_at) VALUES(?,?,?,?,?,?,?)').bind(id,id,JSON.stringify(sub),JSON.stringify(body.films),body.cadence,await current(env.DB),new Date().toISOString()).run();
  return json({ok:true});
 }
 if(!path.startsWith('/admin/')||!admin(request,env))return json({error:'Not found'},404);
 if(path==='/admin/sync'&&method==='POST'){
  await env.DB.prepare('DELETE FROM rate_limits WHERE hour<?').bind(Math.floor(Date.now()/3600000)-2).run();
  const body=await parse(request);if(!Array.isArray(body.events)||body.events.length>10000)return json({error:'Invalid event data'},400);
  const rows=body.events.filter(e=>e&&/^[a-f0-9]{20}$/.test(e.id)&&typeof e.film==='string'&&e.film.length<=160&&typeof e.group==='string'&&e.group.length<=200&&['awards','boxoffice','leaderboard','critical','audience'].includes(e.kind)&&Number.isSafeInteger(e.points)&&/^\d{4}-\d{2}-\d{2}$/.test(e.date));
  if(rows.length!==body.events.length)return json({error:'Invalid event record'},400);
  const initial=await env.DB.prepare("SELECT value FROM metadata WHERE key='initialised'").first();
  for(let i=0;i<rows.length;i+=80)await env.DB.batch(rows.slice(i,i+80).map(e=>env.DB.prepare('INSERT OR IGNORE INTO events(event_id,film,title,kind,points,date) VALUES(?,?,?,?,?,?)').bind(e.id,e.film,e.group,e.kind,e.points,e.date)));
  if(!initial)await env.DB.prepare("INSERT OR IGNORE INTO metadata(key,value) VALUES('initialised','1')").run();
  return json({ok:true,cursor:await current(env.DB)});
 }
 if(path==='/admin/subscriptions'&&method==='GET'){
  const after=url.searchParams.get('after')||'';const list=await env.DB.prepare('SELECT id,subscription_json,films_json,cadence,cursor,created_at,last_digest FROM subscriptions WHERE id>? ORDER BY id LIMIT 100').bind(after).all();return json({subscriptions:list.results});
 }
 if(path==='/admin/events'&&method==='GET'){
  const since=Number(url.searchParams.get('since')||0),until=Number(url.searchParams.get('until')||0);if(!Number.isSafeInteger(since)||!Number.isSafeInteger(until)||since<0||until<since)return json({error:'Invalid cursor'},400);
  const list=await env.DB.prepare('SELECT seq,film,title,kind,points,date FROM events WHERE seq>? AND seq<=? ORDER BY seq LIMIT 1000').bind(since,until).all();return json({events:list.results});
 }
 if(path==='/admin/ack'&&method==='POST'){
  const body=await parse(request,1000);if(!/^[a-f0-9]{64}$/.test(body.id)||!Number.isSafeInteger(body.cursor)||body.cursor<0||body.cursor>await current(env.DB))return json({error:'Invalid acknowledgement'},400);
  if(body.delete===true){await env.DB.prepare('DELETE FROM subscriptions WHERE id=?').bind(body.id).run();return json({ok:true})}
  if(body.digest!==undefined&&!/^\d{4}-\d{2}-\d{2}$/.test(body.digest))return json({error:'Invalid digest date'},400);
  await env.DB.prepare('UPDATE subscriptions SET cursor=MAX(cursor,?),last_digest=COALESCE(?,last_digest) WHERE id=?').bind(body.cursor,body.digest||null,body.id).run();return json({ok:true});
 }
 return json({error:'Not found'},404);
}
export default {async fetch(request,env){try{return await requestHandler(request,env)}catch(e){return json({error:'Notification service unavailable'},500)}}};
