const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = fs.realpathSync(process.argv[2] || path.join(__dirname, '..'));
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.md':'text/plain; charset=utf-8','.diff':'text/plain; charset=utf-8'};
const server=http.createServer((req,res)=>{
  try {
    const u=new URL(req.url,'http://localhost'); const name=decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    const file=fs.realpathSync(path.resolve(root,name));
    if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile()) {res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});res.end(fs.readFileSync(file));
  }catch {res.writeHead(404).end();}
});
(async()=>{
  let browser;
  try {
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const url=`http://127.0.0.1:${server.address().port}/`;
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,headless:true});
    for(const [width,height] of [[2560,1440],[1920,1080],[1440,900],[768,1024],[390,844],[320,720]]){
      const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',acceptDownloads:true});
      const errors=[],bad=[],external=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)bad.push(`${r.status()} ${r.url()}`)});page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('data:'))external.push(r.url())});
      await page.goto(url);await page.waitForFunction(()=>document.querySelector('#next').textContent==='Send first event');
      const counts=()=>page.locator('[data-count]').allTextContents();
      const results=async k=>Promise.all(['base','head'].map(s=>page.locator(`[data-${k}-${s}]`).innerText()));
      const layout=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');
      const next=page.locator('#next');assert.deepEqual(await counts(),['2','1']);await layout();
      await next.click();assert.deepEqual(await counts(),['1','1']);assert.deepEqual(await results('weak'),['—','—']);await layout();
      await next.click();assert.deepEqual(await counts(),['2','1']);await layout();
      await next.click();assert.deepEqual(await results('weak'),['Pass','Pass']);await layout();
      await next.click();assert.deepEqual(await results('regression'),['Fail','Pass']);assert.ok(await next.isDisabled());await layout();
      await page.locator('#previous').click();assert.deepEqual(await results('regression'),['—','—']);
      await page.locator('#reset').click();assert.deepEqual(await counts(),['0','0']);await page.keyboard.press('Enter');assert.deepEqual(await counts(),['1','1']);
      await page.locator('.cp-details summary').click();assert.notEqual(await page.locator('.cp-details').getAttribute('open'),null);await layout();
      for(const a of await page.locator('.cp-links a').all()){
        const href=await a.getAttribute('href');const expected=fs.readFileSync(path.resolve(root,href));
        const [download]=await Promise.all([page.waitForEvent('download'),a.click()]);assert.deepEqual(fs.readFileSync(await download.path()),expected);
      }
      assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);assert.deepEqual(external,[]);
      console.log(`${width}x${height}: PASS (4 downloads, no browser errors or overflow)`);await page.close();
    }
    console.log('CHANGE_PROOF_HTTP_BROWSER_QA_PASS');
  }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
