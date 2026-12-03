// Run with Playwright (or PLAYWRIGHT_MODULE) and local Chrome installed.
// Uses the existing read-only backend fixture; no production requests are made.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { mock, server } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve(process.argv[2] || path.join(require('node:os').tmpdir(), 'urs-topic-modal-qa'));
const files = ['first-mass.html', 'cavite-mutiny.html', 'cry-of-rebellion.html', 'retraction-of-rizal.html'];
const sizes = [[320,700],[375,900],[768,900],[1024,900],[1280,900],[1440,900],[1028,686],[812,375]];
const sourceState = () => {
    const pswp = window.pswp;
    const slide = pswp?.currSlide;
    const box = selector => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};
    };
    const image = slide?.content.element;
    const r = image?.getBoundingClientRect();
    return {
        panel:box('.pswp__topic-panel'),stage:box('.topic-viewer__stage'),
        header:box('.topic-viewer__header'),footer:box('.topic-viewer__footer'),
        dots:box('.topic-viewer__dots'),
        image:r && {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom},
        zoom:slide?.currZoomLevel,initial:slide?.zoomLevels.initial,pan:slide && {...slide.pan},nativeHeight:slide?.height,
        dotTransform:document.querySelector('.topic-viewer__dots').style.transform,dotOffset:document.querySelector('.topic-viewer__dots').offsetTop,
        index:pswp?.currIndex,count:pswp?.getNumItems(),pageWidth:innerWidth,scale:visualViewport.scale,
        label:document.querySelector('.topic-viewer__label').textContent,
        title:document.querySelector('.topic-viewer__image-title').textContent,
        date:document.querySelector('.topic-viewer__date').textContent,
        description:document.querySelector('.topic-viewer__description').textContent,
        source:slide?.data.element.closest('.slide').dataset.description,
        alt:slide?.data.element.querySelector('img').alt,
        overflow:[...document.querySelectorAll('.pswp__topic-panel *')].filter(e=>e.scrollWidth>e.clientWidth+2 && getComputedStyle(e).overflowX==='visible').map(e=>e.className)
    };
};

async function run() {
    fs.mkdirSync(output,{recursive:true});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    const browser=await chromium.launch({channel:'chrome',headless:true});
    const context=await browser.newContext();
    await context.addInitScript(mock);
    const lucide=await context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js');
    const lucideBody=await lucide.text();
    const route = async route => {
        const url=route.request().url();
        if(url.startsWith(base)) return route.continue();
        if(url.includes('supabase-js')) return route.fulfill({contentType:'text/javascript',body:mock});
        if(url.includes('unpkg.com/lucide')) return route.fulfill({contentType:'text/javascript',body:lucideBody});
        if(url.includes('cdn.jsdelivr.net/npm/photoswipe@5.4.4/')) return route.continue();
        return route.abort();
    };
    await context.route('**/*',route);
    const results=[];
    async function open(page) {
        await page.evaluate(()=>{
            document.dispatchEvent(new CustomEvent('topic-image-viewer:open'));
            if(typeof currentSlide === 'function') currentSlide(0);
        });
        const link=page.locator('.slide:visible .topic-image-link');
        await link.scrollIntoViewIfNeeded();
        await page.evaluate(()=>document.addEventListener('topic-image-viewer:open',()=>{
            const e=document.querySelector('.main-content');
            window.__viewerOpeningScroll={x:e.scrollLeft,y:e.scrollTop};
        },{once:true}));
        await link.click();
        await page.waitForFunction(()=>window.pswp?.opener.isOpen && !window.pswp.opener.isOpening && window.pswp.currSlide.content.element?.complete
            && Number(getComputedStyle(document.querySelector('.pswp__topic-panel')).opacity)===1
            && Number(getComputedStyle(document.querySelector('.pswp__topic-surface')).opacity)===1);
        return page.evaluate(()=>window.__viewerOpeningScroll);
    }
    async function close(page,scroll,method='escape') {
        if(method==='button') await page.locator('[data-action="close"]').click();
        else if(method==='overlay') await page.locator('.pswp__bg').click({position:{x:3,y:3}});
        else await page.keyboard.press('Escape');
        await page.locator('.pswp').waitFor({state:'detached'});
        await page.waitForTimeout(40);
        assert.deepEqual(await page.locator('.main-content').evaluate(e=>({x:e.scrollLeft,y:e.scrollTop})),scroll,'Lesson scroll restored');
        assert.equal(await page.evaluate(()=>document.activeElement.matches('.topic-image-link')),true,'Focus returns to source image');
    }
    try {
        for(const file of files) {
            const page=await context.newPage();
            const errors=[];
            page.on('pageerror',e=>errors.push(e.message));
            await page.goto(base+'/'+file,{waitUntil:'domcontentloaded'});
            for(const [width,height] of sizes) {
                await page.setViewportSize({width,height});
                const scroll=await open(page);
                const state=await page.evaluate(sourceState);
                assert.ok(state.panel.x>=10 && state.panel.y>=10 && state.panel.right<=width-10 && state.panel.bottom<=height-10,'Modal stays inset');
                assert.ok(state.image.x>=state.stage.x-1 && state.image.right<=state.stage.right+1,'Image fits stage width');
                assert.ok(state.image.y>=state.stage.y-1 && state.image.bottom<=state.stage.bottom+1,'Image fits stage height: '+JSON.stringify({file,width,height,...state}));
                assert.ok(Math.abs(state.image.width/state.image.height - 0.8)<0.01,'Original image aspect ratio');
                assert.ok(state.dots.y>=state.image.bottom && state.dots.y-state.image.bottom<24,'Dots stay directly below the fitted image: '+JSON.stringify(state));
                assert.deepEqual(state.overflow,[],'Modal copy and controls do not overflow');
                assert.equal(state.scale,1,'Viewer does not zoom the page');
                assert.equal(await page.locator('.topic-viewer__dot').count(),state.count);
                await page.screenshot({path:path.join(output,file.replace('.html','')+`-${width}x${height}.png`)});
                await page.locator('.topic-viewer__copy').hover();
                await page.mouse.wheel(0,100);
                assert.equal(await page.evaluate(()=>window.pswp.currSlide.currZoomLevel),state.initial,'Reading footer does not zoom image');
                await page.locator('.topic-viewer__dot').last().click();
                await page.waitForFunction(()=>window.pswp.currIndex===window.pswp.getNumItems()-1);
                assert.equal(await page.locator('.topic-viewer__counter').innerText(),`${state.count} of ${state.count}`);
                await page.keyboard.press('ArrowRight');
                await page.waitForFunction(()=>window.pswp.currIndex===0);
                assert.equal(await page.locator('[data-action="full-size"]').count(),0,'Footer full-size button is removed');
                await page.locator('[data-action="zoom"]').click();
                await page.waitForTimeout(380);
                assert.ok((await page.evaluate(sourceState)).zoom>state.initial,'Header zoom enlarges the image');
                await page.locator('[data-action="zoom"]').click();
                await page.waitForTimeout(380);
                assert.ok(Math.abs((await page.evaluate(sourceState)).zoom-state.initial)<0.001,'Zoom returns to fitted view');
                await page.keyboard.press('Tab');
                assert.ok(await page.evaluate(()=>window.pswp.element.contains(document.activeElement)),'Focus stays inside modal');
                results.push({file,width,height,...state});
                await close(page,scroll,width===375?'button':width===1028?'overlay':'escape');
            }
            // Inspect every image, including captions that change footer height.
            await page.setViewportSize({width:1028,height:686});
            const scroll=await open(page);
            const count=await page.evaluate(()=>window.pswp.getNumItems());
            for(let i=0;i<count;i++) {
                await page.locator('.topic-viewer__dot').nth(i).click();
                await page.waitForFunction(i=>window.pswp.currIndex===i,i);
                const state=await page.evaluate(sourceState);
                assert.ok(state.source.includes(state.title)||state.alt===state.title
                    ||await page.locator('.infographic-caption h4').innerText()===state.title
                    ||await page.locator('.topic-header h1').innerText()===state.title,'Title uses existing copy');
                assert.ok(state.source.includes(state.description),'Description uses existing copy');
                assert.ok(state.source.includes(state.date)||state.label.includes(state.date),'Date uses existing copy');
            }
            const index = await page.evaluate(()=>window.pswp.currIndex);
            for(const [width,height] of [[375,812],[1440,900],[768,1024],[1028,686]]) {
                await page.setViewportSize({width,height});
                await page.waitForFunction(width=>window.pswp.viewportSize.x===width,width);
                const state=await page.evaluate(sourceState);
                assert.equal(state.index,index,'Live resize preserves slide');
                assert.ok(state.image.y>=state.stage.y-1 && state.image.bottom<=state.stage.bottom+1,'Live resize refits image height');
                assert.ok(state.image.x>=state.stage.x-1 && state.image.right<=state.stage.right+1,'Live resize refits image width: '+JSON.stringify({file,width,height,...state}));
            }
            await close(page,scroll);
            assert.deepEqual(errors,[],file+': no runtime errors');
            console.log('PASS '+file+': 8 viewport sizes, all captions, controls, focus and scroll');
            await page.close();
        }
        const touch=await browser.newContext({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
        await touch.addInitScript(mock);
        await touch.route('**/*',route);
        const page=await touch.newPage();
        await page.goto(base+'/first-mass.html',{waitUntil:'domcontentloaded'});
        const scroll=await open(page);
        const initial=await page.evaluate(sourceState);
        const center={x:initial.stage.x+initial.stage.width/2,y:initial.stage.y+initial.stage.height/2};
        const cdp=await touch.newCDPSession(page);
        const points=distance=>[{x:center.x-distance,y:center.y,id:1},{x:center.x+distance,y:center.y,id:2}];
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(30)});
        for(let step=1;step<=12;step++) {
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(30+step*5)});
            await page.waitForTimeout(16);
        }
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.waitForTimeout(400);
        const zoomed=await page.evaluate(sourceState);
        assert.ok(zoomed.zoom>initial.zoom*1.5,'Pinch zoom enlarges the image');
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...center,id:1}]});
        for(let step=1;step<=12;step++) {
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:center.x+step*4,y:center.y+step*2,id:1}]});
            await page.waitForTimeout(16);
        }
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.waitForTimeout(300);
        const panned=await page.evaluate(sourceState);
        assert.notDeepEqual(panned.pan,zoomed.pan,'Enlarged image pans');
        assert.equal(panned.scale,1,'Pinch does not zoom the webpage');
        assert.equal(panned.pageWidth,375);
        await close(page,scroll,'button');
        await touch.close();
        fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));
        console.log('PASS touch pinch/pan and '+results.length+' modal viewport checks. Artifacts: '+output);
    } finally { await browser.close(); server.close(); }
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1;});
