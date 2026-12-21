import {check} from './worker.mjs';
import assert from 'node:assert/strict';
for(const [age,runs,result] of [[1,[],'fresh'],[60,[{status:'queued'}],'recent'],[60,[{status:'completed',conclusion:'success',updated_at:new Date(-10*60000).toISOString()}],'recent'],[60,[],'requested']]){
 let posts=0;
 const request=async(url,opts)=>{
  if(url.includes('github.io')){assert.equal(opts,undefined);return Response.json({checked:new Date(-60000*age)})}
  if(opts.method==='POST'){posts++;assert.deepEqual(JSON.parse(opts.body),{ref:'main'});return new Response(null,{status:204})}
  return Response.json({workflow_runs:runs})
 };
 assert.equal(await check({GH_ACTIONS_TOKEN:'test'},request,0),result);
 assert.equal(posts,Number(result==='requested'));
}
