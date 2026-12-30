const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const f=path.join(__dirname,'../www',q.url==='/'?'index.html':q.url.split('?')[0]);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f))}).listen(8123);
const U=process.env.JEUX; if(!U){console.error('JEUX=dossier contenant vos jeux Spectrum, dont Knight Lore');process.exit(1)}
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const cx=await b.newContext({viewport:{width:800,height:360},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await cx.newPage();
 p.on('console',m=>console.log('[c]',m.text()));p.on('pageerror',e=>console.log('[ERR]',e.message));
 const shot=n=>p.screenshot({path:'/tmp/u-'+n+'.png'}),w=ms=>p.waitForTimeout(ms),tap=t=>p.locator('.it',{hasText:t}).first().tap();
 await p.goto('http://localhost:8123/');await w(600);await shot('1lib');
 await tap('Dock Raid');await w(9000);await shot('2cpc');
 const hold=async(s,ms)=>{const e=await p.locator(s).boundingBox();await p.mouse.move(e.x+e.width/2,e.y+e.height/2);await p.mouse.down();await w(ms);await p.mouse.up()};
 await hold('#bA',200);await w(1200);await hold('#pad [data-d=r]',800);await hold('#bA',500);await shot('3play');
 console.log(await p.evaluate(()=>({q:queued(),ac:ac&&ac.state,node:!!node,run:running,t:ac&&ac.currentTime,pushed})));
 await p.locator('#bPause').tap();await w(400);await shot('4pause');await tap('Sauvegarder');await w(300);
 await p.locator('#bKeys').tap();await w(300);await shot('5kbd');await p.locator('#bKeys').tap();
 await p.locator('#bGames').tap();await w(500);
 const files=fs.readdirSync(U).filter(f=>/\.(z80|tap|tzx|z64)$/.test(f)).map(f=>({name:f,mimeType:'application/octet-stream',buffer:fs.readFileSync(path.join(U,f))}));
 const [fc]=await Promise.all([p.waitForEvent('filechooser'),tap('Ajouter')]);await fc.setFiles(files);await w(1200);await shot('6imp');
 await tap('Knight Lore');await w(5000);await p.locator('#bKeys').tap();await w(200);
 await p.locator('#kbd button',{hasText:/^2$/}).tap();await w(500);await p.locator('#kbd button',{hasText:/^0$/}).tap();await w(300);await p.locator('#bKeys').tap();await w(5000);await hold('#pad [data-d=u]',700);await shot('7kl');
 console.log(await p.evaluate(()=>({q:queued(),fps:0,title:game&&game.title})));
 await p.locator('#bGames').tap();await w(500);await p.locator('.it',{hasText:'Knight Lore'}).first().locator('.more').tap();await w(300);await shot('8opt');
 await tap('Commandes');await w(200);await shot('9ctl');await p.evaluate(()=>dockBack());await w(200);await tap('Reprendre');await w(1500);
 await p.evaluate(()=>{prefs.wide=true;savePrefs()});await w(300);await shot('10wide');
 await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
