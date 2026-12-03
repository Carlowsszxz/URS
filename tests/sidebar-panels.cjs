// Audit all HTML entry points for vertically clipped sidebar cards.
// Supabase is mocked; no production account/data changes are made.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { mock, server, root } = require('./responsive-browser.cjs');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const output = path.resolve(process.argv[2] || path.join(require('node:os').tmpdir(),'urs-sidebar-panel-qa'));
const sizes = [[375,700],[768,600],[1024,768],[1280,600],[1440,900],[1536,780],[1920,980],[1440,400]];
const files = fs.readdirSync(root).filter(file=>file.endsWith('.html')).sort();
function inspect() {
    const visible = element => element.getClientRects().length && getComputedStyle(element).visibility!=='hidden';
    return [...document.querySelectorAll('.right-sidebar, .left-sidebar')].filter(visible).map(sidebar=>{
        const style=getComputedStyle(sidebar);
        const cards=[...sidebar.querySelectorAll('.widget, .widget-content, .widget-body')].filter(visible);
        const clipped=cards.filter(card=>card.scrollHeight>card.clientHeight+2 && ['hidden','clip'].includes(getComputedStyle(card).overflowY)).map(card=>({
            selector:card.className,heading:card.querySelector('h2,h3,h4')?.textContent.trim(),height:card.clientHeight,contentHeight:card.scrollHeight,shrink:getComputedStyle(card).flexShrink
        }));
        return {side:sidebar.className,height:sidebar.clientHeight,contentHeight:sidebar.scrollHeight,overflow:style.overflowY,clipped};
    });
}
async function run() {
    fs.mkdirSync(output,{recursive:true});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    const browser=await chromium.launch({headless:true,channel:'chrome'});
    const context=await browser.newContext({reducedMotion:'reduce'});
    await context.addInitScript(mock);
    const [icons,animations]=await Promise.all([
        context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js').then(response=>response.text()),
        context.request.get('https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js').then(response=>response.text())
    ]);
    await context.route('**/*',route=>{
        const url=route.request().url();
        if(url.startsWith(base)) return route.continue();
        if(url.includes('supabase-js')) return route.fulfill({contentType:'text/javascript',body:mock});
        if(url.includes('unpkg.com/lucide')) return route.fulfill({contentType:'text/javascript',body:icons});
        if(url.includes('lottie-web')) return route.fulfill({contentType:'text/javascript',body:animations});
        if(url.includes('cdn.jsdelivr.net/npm/photoswipe@5.4.4/')) return route.continue();
        return route.abort();
    });
    const results=[];
    try {
        for(const file of files) {
            const page=await context.newPage();
            const errors=[];
            page.on('pageerror',error=>errors.push(error.message));
            await page.goto(base+'/'+file+(file==='quiz-template.html'?'?quizId=1':''),{waitUntil:'domcontentloaded'});
            await page.waitForTimeout(200);
            for(const [width,height] of sizes) {
                await page.setViewportSize({width,height});
                const right=page.locator('.main-layout > .right-sidebar');
                const toggle=page.locator('.sidebar-toggle-right').first();
                if(await right.count() && !await right.isVisible() && await toggle.count() && await toggle.isVisible()) await toggle.click();
                await page.waitForTimeout(100);
                const panels=await page.evaluate(inspect);
                results.push({file,width,height,panels,errors:[...new Set(errors)]});
                if(file==='games.html'&&width===1536) await page.screenshot({path:path.join(output,'game-guide-top.png')});
                if(process.env.QA_ASSERT==='1') {
                    for(const panel of panels) assert.deepEqual(panel.clipped,[],`${file} ${width}x${height}: clipped panels`);
                    if(file==='games.html'&&width>1200) {
                        await right.evaluate(e=>{e.scrollTop=e.scrollHeight;});
                        const reach=await page.locator('.game-guide-widget .idea-card').last().evaluate(e=>{
                            const sidebar=e.closest('.right-sidebar');
                            return {bottom:e.getBoundingClientRect().bottom,limit:Math.min(innerHeight,sidebar.getBoundingClientRect().bottom),scroll:sidebar.scrollTop};
                        });
                        assert.ok(reach.bottom<=reach.limit+2,'Last Game Guide entry is reachable');
                        if(width===1536) await page.screenshot({path:path.join(output,'game-guide-bottom.png')});
                        await right.evaluate(e=>{e.scrollTop=0;});
                        if(width===1440&&height===400) {
                            await right.hover();
                            await page.mouse.wheel(0,800);
                            await page.waitForTimeout(100);
                            assert.ok(await right.evaluate(e=>e.scrollTop>0),'Mouse wheel scrolls guide in short windows');
                        }
                    }
                }
            }
            const affected=results.filter(result=>result.file===file&&result.panels.some(panel=>panel.clipped.length));
            console.log(file+': '+(affected.length?affected.map(result=>`${result.width}x${result.height} ${result.panels.flatMap(panel=>panel.clipped.map(card=>card.heading||card.selector)).join(', ')}`).join('; '):'no clipped sidebar panels'));
            await page.close();
        }
        fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));
        console.log(`Audited ${files.length} HTML entry points at ${sizes.length} viewport sizes (${results.length} checks).`);
    } finally {await browser.close();server.close();}
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1;});
