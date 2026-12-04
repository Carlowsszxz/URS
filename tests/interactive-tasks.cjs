// Real activity definitions with mocked sessions/progress. Never writes production data.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { mock, server } = require('./responsive-browser.cjs');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const output = path.resolve(process.argv[2] || path.join(require('node:os').tmpdir(),'urs-interactive-task-qa'));
const progressFixture = String.raw`(() => {
    const rows = [{id:'existing',user_id:'responsive-qa',task_id:'timeline-cavite',score:1,max_score:8,is_completed:false}];
    window.taskFixture={rows,writes:[]};
    const original=window.supabaseClient.from;
    window.supabaseClient.from=table=>{
        if(table!=='user_task_progress') return original(table);
        let filters=[],single=false,payload,method;
        const query=new Proxy({}, {get(_,key){
            if(key==='then') return resolve=>{
                const matches=row=>filters.every(([column,value])=>row[column]===value);
                if(payload){
                    const data=Array.isArray(payload)?payload[0]:payload;
                    taskFixture.writes.push({...data});
                    if(method==='update') Object.assign(rows.find(matches),data);
                    else rows.push({id:'fixture-'+rows.length,...data});
                    return Promise.resolve(resolve({data:[data],error:null}));
                }
                const data=rows.filter(matches);
                return Promise.resolve(resolve({data:single?(data[0]||null):data,error:null}));
            };
            if(key==='eq') return(column,value)=>{filters.push([column,value]);return query;};
            if(key==='single') return()=>{single=true;return query;};
            if(key==='update'||key==='insert') return data=>{payload=data;method=key;return query;};
            return()=>query;
        }});
        return query;
    };
})();`;
async function run() {
    fs.mkdirSync(output,{recursive:true});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    const browser=await chromium.launch({headless:true,channel:'chrome'});
    const context=await browser.newContext({reducedMotion:'reduce'});
    await context.addInitScript(mock+progressFixture);
    const icons=await(await context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js')).text();
    await context.route('**/*',route=>{
        const url=route.request().url();
        if(url.startsWith(base)) return route.continue();
        if(url.includes('supabase-js')) return route.fulfill({contentType:'text/javascript',body:''});
        if(url.includes('unpkg.com/lucide')) return route.fulfill({contentType:'text/javascript',body:icons});
        return route.abort();
    });
    try {
        const page=await context.newPage();
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.goto(base+'/interactive-tasks.html');
        await page.waitForTimeout(150);
        const ids=await page.evaluate(()=>Object.keys(TaskManager.tasks));
        assert.equal(ids.length,12);
        assert.equal(await page.locator('.task-card').count(),13,'Twelve activities and the concept-map link remain');
        assert.equal(await page.locator('.topic-header[aria-expanded="true"]').count(),1);
        const modal=page.locator('#taskModal');
        const start=id=>page.locator(`.task-btn[onclick="openTask('${id}')"]`);
        async function open(id) {
            const button=start(id);
            const section=button.locator('xpath=ancestor::div[contains(@class,"topic-section")]');
            if(await section.locator('.topic-header').getAttribute('aria-expanded')==='false') await section.locator('.topic-header').click();
            await button.click();
            await modal.waitFor({state:'visible'});
        }
        for(const [width,height] of [[320,700],[375,900],[768,900],[1024,900],[1280,900],[1440,900],[812,375]]) {
            await page.setViewportSize({width,height});
            for(const id of ids) {
                await open(id);
                const layout=await modal.evaluate(e=>{
                    const box=element=>{const r=element.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom};};
                    const dialog=e.querySelector('.task-modal');
                    return {dialog:box(dialog),footer:box(e.querySelector('.modal-footer')),overflow:[...e.querySelectorAll('*')].filter(child=>child.scrollWidth>child.clientWidth+2&&getComputedStyle(child).overflowX==='visible').map(child=>child.className)};
                });
                assert.ok(layout.dialog.x>=10&&layout.dialog.right<=width-10);
                assert.ok(layout.dialog.y>=10&&layout.dialog.bottom<=height-10,`${id} ${width}x${height}: ${JSON.stringify(layout.dialog)}`);
                assert.ok(layout.footer.bottom<=height-10,'Footer controls remain visible');
                assert.deepEqual(layout.overflow,[],`${id} ${width}: no dialog overflow`);
                if(['timeline-cavite','matching-figures','fillblank-cavite'].includes(id)&&[375,1440].includes(width)) await page.screenshot({path:path.join(output,`${id}-${width}.png`)});
                await page.keyboard.press('Shift+Tab');
                assert.ok(await page.evaluate(()=>document.getElementById('taskModal').contains(document.activeElement)),'Keyboard focus stays in the dialog');
                await page.keyboard.press('Escape');
                assert.equal(await modal.isVisible(),false);
                assert.ok(await start(id).evaluate(e=>document.activeElement===e),'Focus returns to Start');
            }
        }
        // Verify direct checkbox interaction, reset on reopen, and a single score write per submit.
        await page.setViewportSize({width:1024,height:900});
        await open('timeline-cavite');
        await page.locator('.timeline-check').first().click();
        assert.equal(await page.evaluate(()=>timelineSelectionOrder.length),1);
        assert.equal(await page.locator('.timeline-check').first().isChecked(),true);
        await page.locator('#cancelTaskBtn').click();
        await open('timeline-cavite');
        assert.equal(await page.evaluate(()=>timelineSelectionOrder.length),0);
        assert.equal(await page.locator('.timeline-check:checked').count(),0);
        await page.locator('#cancelTaskBtn').click();
        for(const id of ids) {
            await open(id);
            const expected=await page.evaluate(()=>{
                [...document.querySelectorAll('#taskContent .timeline-item')].sort((a,b)=>Number(a.dataset.order)-Number(b.dataset.order)).forEach(element=>selectTimelineItem(element));
                document.querySelectorAll('#taskContent .match-answer').forEach(select=>select.value=select.dataset.answer);
                document.querySelectorAll('#taskContent .blank-input').forEach(input=>input.value=input.dataset.answer);
                return TaskManager.tasks[TaskManager.currentTask].check();
            });
            const count=await page.evaluate(()=>taskFixture.writes.length);
            await page.locator('#submitTaskBtn').click();
            await page.waitForFunction(previous=>taskFixture.writes.length===previous+1,count);
            assert.equal(await page.locator('#taskContent .task-result h3').innerText(),`You got ${expected.score}/${expected.max}`);
            const written=await page.evaluate(()=>taskFixture.writes.at(-1));
            assert.equal(written.task_id,id);
            assert.equal(written.score,expected.score);
            assert.equal(written.max_score,expected.max);
            assert.equal(written.is_completed,expected.score/expected.max>=.7);
            await page.locator('#cancelTaskBtn').click();
            await open(id);
            assert.equal(await page.locator('#submitTaskBtn').isVisible(),true,'Submit is restored on reopening');
            await page.locator('#closeTaskModal').click();
        }
        // Native topic buttons respond to the keyboard and preserve accordion state.
        const second=page.locator('.topic-header').nth(1);
        await second.focus();
        await page.keyboard.press('Enter');
        assert.equal(await second.getAttribute('aria-expanded'),'true');
        await page.keyboard.press('Space');
        assert.equal(await second.getAttribute('aria-expanded'),'false');
        assert.equal(await page.locator('.task-btn[onclick*="structured-concept-map.html"]').count(),1);
        await page.waitForTimeout(150);
        assert.deepEqual(errors,[],'No runtime errors after completing/reopening activities');
        console.log('PASS: 12 activity dialogs at seven sizes (84 checks), all scoring/submission payloads, checkbox selection, close/reopen, keyboard focus and accordion controls.');
        console.log('Artifacts: '+output);
    } finally {await browser.close();server.close();}
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1;});
