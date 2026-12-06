import assert from 'node:assert/strict';
import worker,{validEndpoint,validateSubscription} from '../notifications/worker.mjs';
const valid=['https://fcm.googleapis.com/fcm/send/abc','https://updates.push.services.mozilla.com/wpush/v2/a','https://web.push.apple.com/QWE','https://foo.push.apple.com/x','https://foo.notify.windows.com/x'];
for(const endpoint of valid)assert.equal(validEndpoint(endpoint),true,endpoint);
for(const endpoint of ['http://fcm.googleapis.com/a','https://fcm.googleapis.com.evil.test/a','https://evil.test/a','https://user@fcm.googleapis.com/a','https://127.0.0.1/a','https://push.apple.com/a'])assert.equal(validEndpoint(endpoint),false,endpoint);
const base={subscription:{endpoint:valid[0],keys:{p256dh:'A'.repeat(87),auth:'a'.repeat(22)}},films:['Film A','Film B'],cadence:'instant'};
assert.equal(validateSubscription(base),true);assert.equal(validateSubscription({...base,films:[]}),false);assert.equal(validateSubscription({...base,films:['a','a']}),false);assert.equal(validateSubscription({...base,cadence:'spam'}),false);assert.equal(validateSubscription({...base,subscription:{...base.subscription,endpoint:'https://example.com/private'}}),false);
const forbidden=await worker.fetch(new Request('https://x.workers.dev/admin/subscriptions'),{ADMIN_SECRET:'secret'.repeat(8)});assert.equal(forbidden.status,404);
const cors=await worker.fetch(new Request('https://x.workers.dev/subscription',{method:'POST',headers:{Origin:'https://evil.test'}}),{});assert.equal(cors.status,403);
console.log('Push endpoint allow-list, selection validation and admin access passed.');
// Exercise initial seeding, per-device cursors, authenticated reads and unsubscribe.
class Database {
 constructor(){this.meta=false;this.events=[];this.subs=new Map();this.rates=new Map()}
 prepare(sql){let db=this,params=[];return {bind(...args){params=args;return this},async first(){
  if(sql.includes('SELECT value FROM metadata'))return db.meta?{value:'1'}:null;
  if(sql.includes('SELECT COALESCE(MAX(seq)'))return {seq:db.events.length};
  if(sql.includes('SELECT id FROM subscriptions'))return db.subs.has(params[0])?{id:params[0]}:null;
  if(sql.startsWith('INSERT INTO rate_limits')){let count=(db.rates.get(params[0])||0)+1;db.rates.set(params[0],count);return {count}}
  throw Error(sql)
 },async run(){
  if(sql.startsWith('INSERT OR IGNORE INTO metadata'))db.meta=true;
  else if(sql.startsWith('INSERT OR IGNORE INTO events')){if(!db.events.some(e=>e.event_id===params[0]))db.events.push({seq:db.events.length+1,event_id:params[0],film:params[1],title:params[2],kind:params[3],points:params[4],date:params[5]})}
  else if(sql.startsWith('INSERT INTO subscriptions'))db.subs.set(params[0],{id:params[0],subscription_json:params[2],films_json:params[3],cadence:params[4],cursor:params[5],created_at:params[6]});
  else if(sql.startsWith('DELETE FROM subscriptions'))db.subs.delete(params[0]);
  else if(sql.startsWith('DELETE FROM rate_limits')){}
  else throw Error(sql);return {success:true}
 },async all(){if(sql.includes('FROM subscriptions'))return {results:[...db.subs.values()].filter(s=>s.id>params[0])};if(sql.includes('FROM events'))return {results:db.events.filter(e=>e.seq>params[0]&&e.seq<=params[1])};throw Error(sql)}}
 }
 async batch(batch){return Promise.all(batch.map(stmt=>stmt.run()))}
}
const db=new Database(),adminSecret='s'.repeat(48),env={DB:db,ADMIN_SECRET:adminSecret};
const request=(path,method='GET',data,auth=adminSecret,origin)=>new Request('https://example.workers.dev'+path,{method,headers:{Authorization:'Bearer '+auth,...(origin?{Origin:origin,'CF-Connecting-IP':'192.0.2.1'}:{})},...(data?{body:JSON.stringify(data)}:{})});
const oldEvent={id:'a'.repeat(20),film:'Film A',group:'Past awards',kind:'awards',points:10,date:'2026-12-01'};
let response=await worker.fetch(request('/admin/sync','POST',{events:[oldEvent]}),env);assert.equal(response.status,200);
const browserToken='b'.repeat(43);response=await worker.fetch(request('/subscription','POST',base,browserToken,'https://harrydbarnes.github.io'),env);assert.equal(response.status,200);
assert.equal([...db.subs.values()][0].cursor,1,'a new device must not receive historical events');
const newEvent={...oldEvent,id:'c'.repeat(20),group:'New awards'};response=await worker.fetch(request('/admin/sync','POST',{events:[oldEvent,newEvent]}),env);assert.equal((await response.json()).cursor,2);
response=await worker.fetch(request('/admin/events?since=1&until=2'),env);assert.equal((await response.json()).events[0].title,'New awards');
response=await worker.fetch(request('/subscription','DELETE',null,browserToken,'https://harrydbarnes.github.io'),env);assert.equal(response.status,200);assert.equal(db.subs.size,0);
console.log('Initial event seed, new subscription cursor, new events and unsubscribe passed.');
