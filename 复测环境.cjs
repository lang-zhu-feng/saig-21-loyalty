const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {chromium}=require('playwright')
module.exports=function suite(report,defaultPort){
const python=process.env.PYTHON_EXE||'python', n=+fs.readFileSync(path.join(__dirname,'number'),'utf8').trim(), dir=fs.mkdtempSync(path.join(__dirname,'saig-'+n+'-')),port=process.env.TEST_PORT||defaultPort,base='http://127.0.0.1:'+port+'/',log=[],errors=[];
const stamp='09-'+Date.now()+'-'
const outdir=path.join(__dirname,'验证'),shotdir=path.join(__dirname,'截图')
for(const d of [outdir,shotdir])fs.mkdirSync(d,{recursive:true});
let proc,browser
const standalone=report==='独立工程实测.json'
const files=standalone?fs.readFileSync(path.join(__dirname,'Dockerfile'),'utf8').match(/^COPY (.+) \.\/$/m)[1].split(' '):[]
const release=standalone?fs.mkdtempSync(path.join(__dirname,'release-21-')):__dirname
for(const f of files)fs.copyFileSync(path.join(__dirname,f),path.join(release,f))
const sleep=t=>new Promise(r=>setTimeout(r,t))
async function stop(){if(!proc||proc.exitCode!==null||proc.signalCode!==null)return;const done=new Promise(r=>proc.on('exit',r));proc.kill();await done}
async function start(){
 const check=require('node:net').createServer()
 await new Promise((resolve,reject)=>{
   check.once('error',()=>reject(Error('测试端口被占用，请更改 TEST_PORT')))
   check.listen(+port,'127.0.0.1',()=>check.close(resolve))
 })
 proc=cp.spawn(python,['-B','-u',report==='独立工程实测.json'?'server.py':'launch.py'],{cwd:release,env:{...process.env,SAIG_DATA:dir,BIND_HOST:'127.0.0.1',PUBLIC_BASE_URL:'',SAIG_HEADLESS:'1',LOCAL_ONLY:'1',PYTHONUTF8:'1',PORT:String(port)},windowsHide:true,stdio:['ignore','inherit','inherit']});for(let i=0;i<80;i++){if(proc.exitCode!==null)throw Error("测试服务提前退出");try{const r=await fetch(base+'health');if((await r.json()).project===n&&fs.existsSync(path.join(dir,'owner.key'))&&proc.exitCode===null)return}catch{}await sleep(180)}throw Error('启动失败')}
async function api(op,data={},token='',status=200){
 const r=await fetch(base+'api/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-Session':token},body:JSON.stringify(data)}),a=await r.json();
 assert.equal(r.status,status,op+' '+(a.error||'状态异常'));return a
}
const login=async name=>(await api('login',{code:fs.readFileSync(path.join(dir,name+'.key'),'ascii')})).token
async function page(url='',name='',width=1366){
 const p=await browser.newPage({viewport:{width,height:width<600?865:930}});p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(9000)
 if(name)await p.addInitScript(([k,v])=>{sessionStorage.setItem(k,v)},['s'+port+(new URL(base+url).searchParams.get('view')||'home'),await login(name)])
 await p.route('https://**/*',r=>r.abort());await p.goto(base+url);await p.waitForFunction(()=>!document.querySelector('#main').textContent.includes('正在连接'));return p
}
async function shot(p,s){
 await p.waitForTimeout(350);await p.evaluate(()=>{document.querySelector('#toast').hidden=true;window.scrollTo(0,0)})
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),s+' 超宽')
 await p.screenshot({path:path.join(shotdir,stamp+s+'.png'),fullPage:true})
}
function save(s,data){fs.writeFileSync(path.join(outdir,stamp+s),JSON.stringify(data,null,2))}
function ok(name,info=''){log.push({name,info});console.log('✓',name,info)}
async function run(fn){
 try{
  await start();browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'msedge'}),headless:true,args:['--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']});
  console.log("证据前缀",stamp);if(standalone)ok('按 Dockerfile 清单复制到空目录后独立启动',files);await fn()
  assert.deepEqual(errors,[]);save(report,{n,port:+port,browser:browser.version(),at:new Date().toISOString(),mode:'本机独立临时 SQLite 库 · '+(process.env.CHROME?'Chromium':'Edge')+' · 模拟业务数据',tests:log})
 }catch(e){console.error(e,errors);process.exitCode=1}
 finally{if(browser)await browser.close();await stop();for(const f of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,f));fs.rmdirSync(dir);if(standalone){for(const f of files)fs.unlinkSync(path.join(release,f));fs.rmdirSync(release)}}
}

return {fs,path,cp,assert,python,n,dir,port,base,log,errors,stamp,outdir,shotdir,sleep,stop,start,api,login,page,shot,save,ok,run}
}
