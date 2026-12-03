const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

async function run() {
    let profiles = [{id:'a',full_name:'Current Profile',avatar_url:'/new.png'}, {id:'b',full_name:'Registered Name',avatar_url:null}];
    let failure = false;
    const calls = [];
    const client = {
        auth:{ getSession:async()=>({data:{session:{user:{id:'a',email:'private@example.com',user_metadata:{full_name:'Old Metadata'}}}}}) },
        rpc:async(name,args)=>{
            assert.equal(name,'get_leaderboard_profiles');
            assert.ok(args.player_ids.length<=100);
            calls.push(args.player_ids);
            return failure ? {error:{message:'Profile lookup denied'}} : {data:profiles.filter(profile=>args.player_ids.includes(profile.id)),error:null};
        }
    };
    const sandbox = {window:{supabaseClient:client},console:{error(){}}};
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../JS/db-helpers.js'),'utf8')+'\nglobalThis.database=DB;',sandbox);
    const db = sandbox.database;
    const scores = [{user_id:'b',score:100,user_name:'User'},{user_id:'a',score:90,user_name:'Stale snapshot'}, {user_id:'c',score:80,user_name:'User'}, {user_id:'d',score:70,user_name:'Saved Player'}];
    const before = JSON.stringify(scores);
    let result = await db.enrichLeaderboard(scores);
    assert.equal(result.success,true);
    assert.deepEqual(Array.from(result.data, row=>row.user_name),['Registered Name','Current Profile','User','Saved Player']);
    assert.equal(result.data[1].avatar_url,'/new.png');
    assert.equal(result.currentUserId,'a');
    assert.equal(JSON.stringify(scores),before,'Enrichment must not mutate or reorder scores');
    assert.ok(!JSON.stringify(result).includes('private@example.com'),'Emails never become display identities');
    profiles = [{id:'a',full_name:'Renamed Profile',avatar_url:'/changed.png'}];
    result = await db.enrichLeaderboard(scores);
    assert.equal(result.data[1].user_name,'Renamed Profile');
    assert.equal(result.data[1].avatar_url,'/changed.png');
    failure = true;
    result = await db.enrichLeaderboard(scores);
    assert.equal(result.success,false,'Lookup failures must not silently render generic players');
    assert.equal(result.data,undefined);
    failure = false;
    calls.length = 0;
    await db.enrichLeaderboard(Array.from({length:201},(_,i)=>({user_id:String(i),score:i})));
    assert.deepEqual(calls.map(ids=>ids.length),[100,100,1]);
    console.log('PASS shared leaderboard identities: live profiles, registration names, genuine fallbacks, avatars, unchanged scores, bounded requests and explicit errors.');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
