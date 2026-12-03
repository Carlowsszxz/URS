// Uses real page/game scripts with mocked scores, identities and writes. No live game data is changed.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { server } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve(process.argv[2] || path.join(require('node:os').tmpdir(), 'urs-leaderboard-qa'));
const fixture = String.raw`(() => {
    const ids = Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
    const user = {id:ids[0],email:'private@example.com',user_metadata:{full_name:'Old Account Name'}};
    const now = new Date();
    const created = offset=>new Date(now-offset*1000).toISOString();
    const score = (i,points,offset)=>({id:String(i)+'-'+offset,user_id:ids[i],score:points,correct_answers:8,total_questions:10,time_taken:45,best_streak:3,performance_grade:'A',created_at:created(offset),updated_at:created(offset)});
    const rows = [score(1,1200,30),score(0,950,100),score(3,950,20),score(2,400,10),score(4,300,5),score(1,100,5)];
    const state = window.leaderboardFixture = {
        ids,queries:[],writes:[],failProfiles:false,
        profiles:[
            {id:ids[0],full_name:'Current Profile',avatar_url:'/Images/favicon.png'},
            {id:ids[1],full_name:'Registered Player',avatar_url:'/Images/favicon.png'},
            {id:ids[2],full_name:' ',avatar_url:null},
            {id:ids[3],full_name:'<img src=x onerror="window.injected=true">',avatar_url:'javascript:window.injected=true'},
            {id:ids[4],full_name:'A long academic display name for checking narrow leaderboard columns',avatar_url:'/missing-avatar.png'}
        ]
    };
    const tables = {
        trivia_scores:rows,timeline_scores:rows,
        leaderboards:rows.map(row=>({...row,game_name:'4 Pics 1 Word',user_name:row.user_id===ids[2]?'User':'Stale Saved Name',level_reached:4,played_at:row.created_at})),
        game_scores:rows.slice(0,5).map(row=>({...row,score:Math.min(8,Math.round(row.score/150)),level:8,game_type:'guess-that-hero'}))
    };
    function query(table) {
        const args = {table,filters:[],orders:[],limit:Infinity,columns:'*'};
        const chain = new Proxy({}, {get(_,key) {
            if(key==='then') return resolve=>{
                state.queries.push({...args});
                if(table==='game_scores' && (/user_email|user_name|max_score|percentage|user:user_id/.test(args.columns) || args.filters.some(f=>f[1]==='game_name'))) {
                    return Promise.resolve(resolve({data:null,error:{message:'Invalid game_scores column/relationship'}}));
                }
                if(args.payload) {
                    state.writes.push({table,...args.payload});
                    return Promise.resolve(resolve({data:[args.payload],error:null}));
                }
                let data = table==='user_profiles' ? [{...state.profiles[0],bio:'Profile bio'}] : [...(tables[table] || [])];
                for(const [op,column,value] of args.filters) data=data.filter(row=>op==='eq'?row[column]===value:op==='gte'?row[column]>=value:value.includes(row[column]));
                data.sort((a,b)=>{for(const [column,ascending] of args.orders){if(a[column]!==b[column]) return (a[column]<b[column]?-1:1)*(ascending?1:-1);}return 0;});
                data=data.slice(0,args.limit);
                return Promise.resolve(resolve({data:args.single?(data[0] || null):data,error:null}));
            };
            if(key==='select') return columns=>{args.columns=columns;return chain;};
            if(['eq','gte','in'].includes(key)) return (column,value)=>{args.filters.push([key,column,value]);return chain;};
            if(key==='order') return (column,options)=>{args.orders.push([column,options.ascending]);return chain;};
            if(key==='limit') return value=>{args.limit=value;return chain;};
            if(['single','maybeSingle'].includes(key)) return ()=>{args.single=true;return chain;};
            if(['upsert','insert'].includes(key)) return payload=>{args.payload=payload;return chain;};
            return ()=>chain;
        }});
        return chain;
    }
    const client = {
        auth:{getSession:async()=>({data:{session:{user}},error:null}),getUser:async()=>({data:{user},error:null}),onAuthStateChange:callback=>{setTimeout(()=>callback('INITIAL_SESSION',{user}),0);return {data:{subscription:{unsubscribe(){}}}};}},
        from:query,
        rpc:async(name,args)=>{
            if(name!=='get_leaderboard_profiles') return {data:[],error:null};
            state.queries.push({rpc:name,ids:args.player_ids});
            return state.failProfiles ? {data:null,error:{message:'Simulated identity lookup failure'}} : {data:state.profiles.filter(row=>args.player_ids.includes(row.id)),error:null};
        },channel:()=>query('channels'),removeChannel(){},storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:'/Images/favicon.png'}})})}
    };
    window.supabase={createClient:()=>client};window.supabaseClient=client;
    localStorage.setItem('userEmail',user.email);
})();`;

async function run() {
    fs.mkdirSync(output,{recursive:true});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    const browser=await chromium.launch({headless:true,channel:'chrome'});
    const context=await browser.newContext({reducedMotion:'reduce'});
    const icons=await (await context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js')).text();
    await context.addInitScript(fixture);
    await context.route('**/*',route=>{
        const url=route.request().url();
        if(url.startsWith(base)) return route.continue();
        if(url.includes('supabase-js')) return route.fulfill({contentType:'text/javascript',body:''});
        if(url.includes('unpkg.com/lucide')) return route.fulfill({contentType:'text/javascript',body:icons});
        return route.abort();
    });
    let viewportChecks=0;
    try {
        for(const file of ['games.html','guess-that-hero.html','4pics1word.html']) {
            const page=await context.newPage();
            const errors=[];
            page.on('pageerror',error=>errors.push(error.message));
            await page.goto(base+'/'+file);
            const boards=file==='games.html'?['trivia','timeline']:['legacy'];
            for(const board of boards) {
                const list=board==='legacy'?'#leaderboardList':`#${board}LeaderboardList`;
                const refresh=async()=>page.evaluate(async ({file,board})=>{
                    if(file==='games.html') {
                        document.querySelectorAll('#triviaModal,#timelineModal').forEach(e=>e.classList.remove('active'));
                        document.getElementById(board+'Modal').classList.add('active');
                        if(board==='trivia'){showScreen('leaderboard');await displayLeaderboard();}
                        else {showTimelineScreen('leaderboard');await loadTimelineLeaderboard();}
                    } else if(file==='guess-that-hero.html') await game.loadLeaderboard();
                    else await loadLeaderboard();
                },{file,board});
                await refresh();
                await page.locator(list+' .rph-leaderboard__entry').first().waitFor({state:'attached'});
                const rows=page.locator(list+' .rph-leaderboard__entry');
                assert.equal(await rows.count(),5,'One best score per player');
                const names=await page.locator(list+' .rph-leaderboard__name').allTextContents();
                assert.ok(names.some(name=>name.includes('Registered Player')),'Account-only name resolves');
                assert.ok(names.some(name=>name.includes('Current Profile')),'Latest profile replaces metadata/snapshot');
                assert.ok(names.some(name=>name==='User'),'Genuinely unavailable identity has a fallback');
                assert.ok(!names.join('').includes('Stale Saved Name'));
                assert.ok(!names.join('').includes('private@example.com'));
                assert.equal(await page.locator(list+' .rph-leaderboard__name img').count(),0,'Player names cannot inject markup');
                assert.equal(await page.evaluate(()=>window.injected),undefined);
                await page.waitForFunction(selector => [...document.querySelectorAll(selector+' img')].filter(image=>image.alt.startsWith('A long')||image.alt.startsWith('<img')).every(image=>image.src.startsWith('data:image/svg+xml,')),list);
                if(file==='games.html') {
                    assert.ok(names[0].includes('Registered Player'));
                    assert.ok(names[1].includes('Current Profile'),'Earlier tied score keeps its rank');
                    const other=board==='trivia'?'timeline_scores':'trivia_scores';
                    await page.evaluate(()=>{leaderboardFixture.queries.length=0;});
                    await page.locator(`#${board}LeaderboardScreen [data-filter="today"]`).click();
                    await page.waitForTimeout(70);
                    const queries=await page.evaluate(()=>leaderboardFixture.queries);
                    assert.ok(queries.some(q=>q.table===board+'_scores'&&q.filters.some(f=>f[0]==='gte')),'Date filter reaches correct game');
                    assert.ok(!queries.some(q=>q.table===other),'Filters cannot update the other game');
                }
                for(const width of [375,768,1024,1280,1440]) {
                    await page.setViewportSize({width,height:900});
                    if(file!=='games.html') {
                        const toggle=page.locator('#sidebarToggleRight');
                        const right=page.locator('.right-sidebar');
                        if(!await page.locator(list).isVisible() && await toggle.isVisible()) await toggle.click();
                        if(!await page.locator(list).isVisible()) await right.evaluate(e=>e.classList.add('mobile-open'));
                    }
                    const overflow=await rows.evaluateAll(entries=>entries.some(e=>e.scrollWidth>e.clientWidth+2));
                    assert.equal(overflow,false,`${file} ${board} ${width}: ranking row fits`);
                    assert.ok(await rows.evaluateAll(entries=>entries.every(e=>Number(getComputedStyle(e).opacity)===1)), 'Ranking rows are visibly rendered');
                    assert.ok(await page.locator(list+' .rph-leaderboard__name').first().evaluate(e=>e.clientWidth>=90), 'Player names have readable width');
                    const bounds=await page.locator(list).boundingBox();
                    assert.ok(bounds&&bounds.x>=-1&&bounds.x+bounds.width<=width+1,'Leaderboard is accessible within viewport');
                    if(width===375||width===1440) await page.screenshot({path:path.join(output,`${file}-${board}-${width}.png`)});
                    viewportChecks++;
                }
                await page.evaluate(()=>{
                    leaderboardFixture.profiles[0].full_name='Renamed Live Profile';
                    leaderboardFixture.profiles[0].avatar_url='/Images/1.png';
                    window.dispatchEvent(new CustomEvent('rph:profile-updated'));
                });
                await page.waitForFunction(selector=>document.querySelector(selector).textContent.includes('Renamed Live Profile'),list);
                assert.ok(await page.locator(list+' img').evaluateAll(images=>images.some(image=>image.src.endsWith('/Images/1.png'))));
                await page.evaluate(()=>{leaderboardFixture.failProfiles=true;});
                await refresh();
                await page.locator(list+' [role="alert"]').waitFor({state:'attached'});
                assert.equal(await rows.count(),0,'Profile errors are not disguised as generic players');
                await page.evaluate(()=>{leaderboardFixture.failProfiles=false;});
                await refresh();
                assert.equal(await rows.count(),5,'Retry restores rows even if scores have not changed');
                await page.evaluate(()=>{leaderboardFixture.profiles[0].full_name='Current Profile';});
            }
            if(file==='guess-that-hero.html') {
                await page.evaluate(async()=>{game.score=6;await game.saveScore(75);});
                const write=await page.evaluate(()=>leaderboardFixture.writes.at(-1));
                assert.equal(write.game_type,'guess-that-hero');
                assert.equal(write.score,6);
                assert.ok(write.level>0);
                assert.ok(!('user_email' in write)&&!('game_name' in write),'Score writes match deployed schema and contain no private email');
            }
            if(file==='4pics1word.html') {
                await page.evaluate(async()=>{score=500;currentIndex=3;await saveGameScore();});
                const write=await page.evaluate(()=>leaderboardFixture.writes.at(-1));
                assert.equal(write.game_name,'4 Pics 1 Word');
                assert.equal(write.score,500);
                assert.equal(write.level_reached,3);
            }
            assert.deepEqual(errors,[],file+': no runtime errors');
            console.log('PASS '+file+': identity, avatar, profile refresh, genuine fallback, errors/retry and game data.');
            await page.close();
        }
        console.log(`PASS ${viewportChecks} populated leaderboard viewport checks. Artifacts: ${output}`);
    } finally {await browser.close();server.close();}
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1;});
