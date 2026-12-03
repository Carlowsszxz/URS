// Run: node tests/responsive-browser.cjs [output-directory]
// Requires Playwright (or PLAYWRIGHT_MODULE pointing to it) and local Chrome.
// Backend calls are mocked; no production account or database is modified.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const output = path.resolve(process.argv[2] || path.join(require('node:os').tmpdir(), 'urs-responsive-qa'));
const widths = process.env.QA_WIDTHS ? process.env.QA_WIDTHS.split(',').map(Number) : [375, 768, 1024, 1280, 1440];
const files = fs.readdirSync(root).filter(file => file.endsWith('.html') && (!process.env.QA_PAGES || process.env.QA_PAGES.split(',').includes(file))).sort();
const mock = String.raw`(() => {
    const user = {id:'responsive-qa',email:'qa@example.com',user_metadata:{full_name:'Layout Reviewer'}};
    const profile = {id:user.id,full_name:'Layout Reviewer',bio:'Responsive layout review',avatar_url:location.origin+'/Images/favicon.png'};
    const loggedIn = !/\/(index|register)\.html$/.test(location.pathname);
    const session = loggedIn ? {user,access_token:'test-only'} : null;
    const query = new Proxy(function(){}, {get(_,key){
        if(key==='then') return resolve => resolve({data:[],error:null,count:0});
        if(key==='single'||key==='maybeSingle') return async()=>({data:profile,error:null});
        return ()=>query;
    },apply(){return query;}});
    const client = {
        auth:{getSession:async()=>({data:{session},error:null}),getUser:async()=>({data:{user:loggedIn?user:null},error:null}),
            onAuthStateChange(callback){setTimeout(()=>callback(/reset-password/.test(location.pathname)?'PASSWORD_RECOVERY':'INITIAL_SESSION',session),0);return {data:{subscription:{unsubscribe(){}}}};}},
        from:()=>query,rpc:async()=>({data:[],error:null}),channel:()=>query,removeChannel(){},
        storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:location.origin+'/Images/favicon.png'}})})}
    };
    window.supabase = {createClient:()=>client};
    window.supabaseClient = client;
    try { localStorage.setItem('userEmail', user.email); } catch (_) { /* Sandboxed video frames have no storage. */ }
})();`;
const server = http.createServer((req,res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const type = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.json':'application/json'};
    res.setHeader('Content-Type',type[path.extname(file).toLowerCase()] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
});

function measure() {
    const visible = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
    const box = e => { if(!e) return null; const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height),display:s.display,position:s.position,columns:s.gridTemplateColumns,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth}; };
    const main = document.querySelector('main.main-content, .main-content, main, .container');
    const overflow = Array.from(document.querySelectorAll('body *')).filter(e=>{
        if(!visible(e) || e.closest('.left-sidebar, .right-sidebar, .modal, .pswp, .header-profile-dropdown, .search-results-dropdown, .map-container')) return false;
        if (e instanceof SVGElement && e.tagName !== 'svg') return false;
        if (e.matches('.header-title-link') && getComputedStyle(e.parentElement).overflowX === 'hidden') return false;
        const r=e.getBoundingClientRect();
        if(r.width===0 || r.height===0) return false;
        return r.right > innerWidth + 2 || r.left < -2 || (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'visible');
    }).slice(0,18).map(e=>({tag:e.tagName,selector:e.id?'#'+e.id:'.'+String(e.className).trim().replace(/\s+/g,'.'),...box(e)}));
    const toggle = document.querySelector('#toggleSidebar, .menu-toggle, .sidebar-toggle-btn');
    const sidebar=document.querySelector('.left-sidebar');
    return {viewport:innerWidth,url:location.pathname,main:box(main),layout:box(document.querySelector('.main-layout')),header:box(document.querySelector('.header')),toggle:visible(toggle)?box(toggle):null,left:box(sidebar),right:box(document.querySelector('.right-sidebar')),image:box(document.querySelector('.slideshow-container')),pageOverflow:document.documentElement.scrollWidth>innerWidth+2,overflow};
}

async function verifyInteractions(page, file, output) {
    const toggle = page.locator('.header #toggleSidebar, .header #menuToggle').first();
    const sidebar = page.locator('.main-layout > .left-sidebar');
    if(await sidebar.count()) {
        for(const width of [375,768,1024,1200]) {
            await page.setViewportSize({width,height:900});
            await page.waitForTimeout(100);
            assert.ok(await toggle.isVisible(),file+': collapsed navigation control');
            const originalWidth=await page.locator('.main-content').evaluate(e=>e.clientWidth);
            await toggle.click();
            await page.waitForTimeout(100);
            assert.equal(await toggle.getAttribute('aria-expanded'),'true',file+': drawer opens once');
            const state=await sidebar.evaluate(e=>({x:e.getBoundingClientRect().x,visible:getComputedStyle(e).visibility,display:getComputedStyle(e).display}));
            assert.ok(state.x>=0 && state.visible==='visible' && state.display!=='none',file+': drawer on screen');
            assert.equal(await page.locator('.main-content').evaluate(e=>e.clientWidth),originalWidth,file+': drawer must not compress content');
            if(width===768) await page.screenshot({path:path.join(output,file.replace('.html','')+'-drawer.png')});
            const dropdown=sidebar.locator('.nav-item-dropdown').first();
            if(await dropdown.count()) {
                const button=dropdown.locator(':scope > .nav-item');
                await button.click();
                const expanded=await button.getAttribute('aria-expanded');
                await button.click();
                assert.notEqual(await button.getAttribute('aria-expanded'),expanded,file+': dropdown toggles once per click');
            }
            await page.keyboard.press('Escape');
            assert.equal(await toggle.getAttribute('aria-expanded'),'false',file+': Escape closes drawer');
            await toggle.click();
            await page.locator('.app-sidebar-backdrop').click({position:{x:width-10,y:100}});
            assert.equal(await toggle.getAttribute('aria-expanded'),'false',file+': backdrop closes drawer');
            const rightToggle=page.locator('.sidebar-toggle-right');
            if(await rightToggle.count() && await rightToggle.isVisible()) {
                await rightToggle.click();
                const right=page.locator('.right-sidebar');
                assert.ok(await right.isVisible(),file+': right drawer opens');
                assert.ok((await right.boundingBox()).x>=0,file+': right drawer fits viewport');
                await page.keyboard.press('Escape');
                assert.equal(await right.isVisible(),false,file+': right drawer closes');
            }
        }
        await toggle.focus();
        await page.keyboard.press('Space');
        assert.equal(await toggle.getAttribute('aria-expanded'),'true',file+': keyboard opens drawer');
        await page.setViewportSize({width:1280,height:900});
        await page.waitForTimeout(100);
        assert.equal(await toggle.getAttribute('aria-expanded'),'false',file+': desktop resize clears drawer');
        assert.equal(await sidebar.evaluate(e=>e.inert),false,file+': desktop links remain interactive');
        const right=page.locator('.right-sidebar');
        if(await right.count()) assert.ok(await right.isVisible(),file+': desktop right sidebar restored');
    }
    if(await page.locator('[data-topic-gallery]').count()) {
        for(const width of [375,768,1024,1280,1440]) {
            await page.setViewportSize({width,height:900});
            await page.locator('.main-content').evaluate(e=>e.scrollTop=0);
            await page.evaluate(()=>document.dispatchEvent(new CustomEvent('topic-image-viewer:open')));
            const slide=page.locator('#slideNumber');
            const before=await slide.innerText();
            await page.locator('.next').click();
            assert.notEqual(await slide.innerText(),before,file+': carousel next');
            await page.locator('.prev').click();
            assert.equal(await slide.innerText(),before,file+': carousel previous');
            const imageLink = page.locator('.slide:visible .topic-image-link');
            await imageLink.scrollIntoViewIfNeeded();
            const mainScroll=await page.locator('.main-content').evaluate(e=>e.scrollTop);
            await imageLink.click();
            await page.locator('.pswp--open').waitFor();
            await page.locator('.pswp__img').first().waitFor({state:'visible'});
            if(width===768) await page.screenshot({path:path.join(output,file.replace('.html','')+'-photoswipe.png')});
            await page.locator('.pswp__button--arrow--next').click();
            await page.locator('.pswp__button--zoom').click();
            await page.keyboard.press('Escape');
            await page.locator('.pswp').waitFor({state:'detached'});
            assert.equal(await page.locator('.main-content').evaluate(e=>e.scrollTop),mainScroll,file+': PhotoSwipe restores lesson position');
            assert.equal((await page.evaluate(measure)).pageOverflow,false,file+': no overflow after viewer closes');
        }
    }
    console.log('INTERACTIONS PASS '+file);
}

async function run() {
    fs.mkdirSync(output,{recursive:true});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    const browser=await chromium.launch({headless:true,channel:'chrome'});
    const context=await browser.newContext({reducedMotion:'reduce'});
    await context.addInitScript(mock);
    // Use the real icon library and pinned PhotoSwipe modules. Other external media
    // and database requests are excluded for repeatable, read-only layout checks.
    const [lucide,lottie]=await Promise.all([
        context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js'),
        context.request.get('https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js')
    ]);
    const lucideBody=await lucide.text();
    const lottieBody=await lottie.text();
    await context.route('**/*',async route=>{
        const url=route.request().url();
        if(url.startsWith(base)) return route.continue();
        if(url.includes('supabase-js')) return route.fulfill({contentType:'text/javascript',body:mock});
        if(url.includes('unpkg.com/lucide')) return route.fulfill({contentType:'text/javascript',body:lucideBody});
        if(url.includes('lottie-web/5.12.2/')) return route.fulfill({contentType:'text/javascript',body:lottieBody});
        if(url.includes('cdn.jsdelivr.net/npm/photoswipe@5.4.4/')) return route.continue();
        return route.abort();
    });
    const results=[];
    try {
        for(const file of files) {
            const page=await context.newPage();
            const errors=[];
            page.on('pageerror',error=>errors.push(error.message));
            await page.setViewportSize({width:1440,height:1000});
            await page.goto(base+'/'+file+(file==='quiz-template.html'?'?quizId=1':''),{waitUntil:'domcontentloaded'});
            await page.waitForTimeout(250);
            for(const width of widths) {
                await page.setViewportSize({width,height:1000});
                await page.waitForTimeout(80);
                const result=await page.evaluate(measure);
                result.file=file; result.errors=[...new Set(errors)];
                results.push(result);
                fs.writeFileSync(path.join(output,'measurements.json'),JSON.stringify(results,null,2));
                if(process.env.QA_SCREENSHOTS !== '0') await page.screenshot({path:path.join(output,file.replace('.html','')+'-'+width+'.png')});
            }
            const failures=results.slice(-widths.length).filter(r=>r.pageOverflow||r.overflow.length);
            console.log(file+': '+widths.length+' widths; '+(failures.length?JSON.stringify(failures.map(r=>({w:r.viewport,overflow:r.overflow.map(e=>e.selector)}))):'no overflow')+'; errors='+JSON.stringify([...new Set(errors)]));
            if(process.env.QA_INTERACTIONS==='1') await verifyInteractions(page,file,output);
            await page.close();
        }
        fs.writeFileSync(path.join(output,'measurements.json'),JSON.stringify(results,null,2));
        if(process.env.QA_ASSERT==='1') {
            for(const r of results) {
                const destination = r.file === 'graphic-organizers.html' ? '/worksheets.html' : '/'+r.file;
                assert.equal(r.url,destination,'Page must reach its intended destination during layout audit');
                assert.equal(r.pageOverflow,false,`${r.file} ${r.viewport}: page overflow`);
                assert.deepEqual(r.overflow,[],`${r.file} ${r.viewport}: content overflow`);
                if(r.layout && r.viewport<=1200) {
                    assert.ok(r.main.width>=r.layout.width-2,`${r.file} ${r.viewport}: main fills collapsed layout`);
                    if(r.left) assert.ok(r.toggle,`${r.file} ${r.viewport}: navigation toggle visible`);
                }
            }
        }
    } finally {await browser.close();server.close();}
    console.log('Saved '+results.length+' page/viewport checks to '+output);
}
module.exports = { mock, server, root };
if (require.main === module) run().catch(error=>{console.error(error);server.close();process.exitCode=1;});
