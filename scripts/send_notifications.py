#!/usr/bin/env python3
"""Deliver opt-in Web Push alerts for newly published, sourced ledger events."""
import datetime as dt, json, os, sys, urllib.error, urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parents[1]
SITE='https://harrydbarnes.github.io/mfl-picture-points/'

def weekly_due(sub, now):
    local=now.astimezone(ZoneInfo('Europe/London'))
    days=(local.weekday()-2)%7
    scheduled=(local-dt.timedelta(days=days)).replace(hour=9,minute=0,second=0,microsecond=0)
    if local<scheduled:scheduled-=dt.timedelta(days=7)
    digest_day=scheduled.date().isoformat()
    try:
        created=dt.datetime.fromisoformat(sub['created_at'].replace('Z','+00:00'))
    except (ValueError,KeyError):return False
    return created < scheduled and (sub.get('last_digest') or '') < digest_day

def selected_events(events,films):
    # Film names come from the same canonical draft catalogue as the ledger.
    selected=set(films)
    return [e for e in events if e.get('film') in selected]

def message(events,cadence):
    titles=list(dict.fromkeys(e['title'] for e in events))
    films=list(dict.fromkeys(e['film'] for e in events))
    heading='Your weekly Picture Points update' if cadence=='weekly' else (titles[0] if len(titles)==1 else 'New updates for your films')
    description=', '.join(films[:3]) + (f' and {len(films)-3} more' if len(films)>3 else '')
    return {'title':heading[:100],'body':(description+' · '+str(len(events))+' new scoring updates. Tap for your breakdown.')[:200], 'url':SITE+'#feed','tag':'picture-points-update'}

class API:
    def __init__(self,url,token):
        from urllib.parse import urlparse
        parts=urlparse(url)
        if parts.scheme!='https' or not parts.hostname or not parts.hostname.endswith('.workers.dev') or parts.username or parts.password or parts.query or parts.fragment:
            raise ValueError('PUSH_SERVICE_URL must be an HTTPS workers.dev address')
        self.url=url.rstrip('/');self.token=token
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self,*args,**kwargs):return None
        self.opener=urllib.request.build_opener(NoRedirect())
    def call(self,path,body=None):
        payload=json.dumps(body,separators=(',',':')).encode() if body is not None else None
        req=urllib.request.Request(self.url+path,data=payload,headers={'Authorization':'Bearer '+self.token,'Content-Type':'application/json'},method='POST' if payload is not None else 'GET')
        try:
            with self.opener.open(req,timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as e:raise RuntimeError('Notification service returned HTTP '+str(e.code)) from None
        except (urllib.error.URLError,TimeoutError,ValueError):raise RuntimeError('Notification service unavailable') from None

def load_events(api,since,until):
    result=[];cursor=since
    while cursor<until:
        rows=api.call(f'/admin/events?since={cursor}&until={until}').get('events',[])
        if not rows:break
        result.extend(rows);cursor=rows[-1]['seq']
    return result

def run(api,send,now):
    ledger=json.loads((ROOT/'data/ledger.json').read_text())
    fields=('id','film','group','kind','points','date')
    events=[{k:e[k] for k in fields} for e in ledger['events']]
    end=api.call('/admin/sync',{'events':events})['cursor']
    after='';sent=failed=0
    while True:
        users=api.call('/admin/subscriptions?after='+after)['subscriptions']
        if not users:break
        for user in users:
            try:
                weekly=user['cadence']=='weekly'
                if weekly and not weekly_due(user,now):continue
                matches=selected_events(load_events(api,user['cursor'],end),json.loads(user['films_json']))
                if matches:
                    send(json.loads(user['subscription_json']),message(matches,user['cadence']))
                    sent+=1
                ack={'id':user['id'],'cursor':end}
                if weekly:ack['digest']=now.astimezone(ZoneInfo('Europe/London')).date().isoformat()
                api.call('/admin/ack',ack)
            except Gone:
                api.call('/admin/ack',{'id':user['id'],'cursor':end,'delete':True})
            except Exception:
                failed+=1 # Do not print subscription details, endpoints or credentials.
        after=users[-1]['id']
        if len(users)<100:break
    print(f'Notification delivery: {sent} sent, {failed} failed. Subsequent runs retry failures.')
    if failed:raise RuntimeError('Some notification deliveries failed')

class Gone(Exception):pass

def main():
    url=os.environ.get('PUSH_SERVICE_URL','').strip();token=os.environ.get('PUSH_ADMIN_SECRET','').strip();vapid=os.environ.get('PUSH_VAPID_PRIVATE_KEY','').strip()
    if not (url and token and vapid):print('Push notifications are not configured; skipping delivery.');return
    if len(token)<32:raise ValueError('Notification admin secret must be at least 32 characters')
    from pywebpush import webpush, WebPushException
    def send(subscription,payload):
        try:webpush(subscription_info=subscription,data=json.dumps(payload,ensure_ascii=False),vapid_private_key=vapid,vapid_claims={'sub':SITE},ttl=86400,timeout=20)
        except WebPushException as exc:
            if getattr(exc.response,'status_code',None) in (404,410):raise Gone() from None
            raise RuntimeError('Push delivery failed') from None
    run(API(url,token),send,dt.datetime.now(dt.timezone.utc))

if __name__=='__main__':
    try:main()
    except Exception as e:print('Notifications failed:',str(e),file=sys.stderr);sys.exit(1)
