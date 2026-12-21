// Cron only. No public dispatch endpoint.
export async function check(env, request = fetch, now = Date.now()) {
  const status = await request('https://harrydbarnes.github.io/mfl-picture-points/data/version.json?t='+now);
  const stamp = status.ok ? Date.parse((await status.json()).checked) : NaN;
  if (Number.isFinite(stamp) && now-stamp < 30*60000 && stamp <= now) return 'fresh';
  if (!env.GH_ACTIONS_TOKEN) throw Error('Missing GH_ACTIONS_TOKEN');
  async function api(path, options={}) {
    const res = await request('https://api.github.com/repos/harrydbarnes/mfl-picture-points/actions/workflows/update.yml/'+path,{
      ...options,redirect:'error',headers:{'User-Agent':'mfl-refresh-watch',Authorization:'Bearer '+env.GH_ACTIONS_TOKEN,'Content-Type':'application/json'}
    });
    if(!res.ok) throw Error('GitHub returned '+res.status);
    return res;
  }
  const {workflow_runs:runs} = await (await api('runs?branch=main&per_page=5')).json();
  if(runs.some(r=>r.status!=='completed'||now-Date.parse(r.created_at)<14*60000||(r.conclusion==='success'&&now-Date.parse(r.updated_at||r.created_at)<35*60000))) return 'recent';
  await api('dispatches',{method:'POST',body:JSON.stringify({ref:'main'})});
  return 'requested';
}
export default {async scheduled(event,env){console.log(await check(env))}};
