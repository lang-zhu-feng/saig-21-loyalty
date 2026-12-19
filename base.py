"""Local web runtime. Per-project copy, independent SQLite state and session keys."""
import sqlite3, sys, os, time, traceback, json, secrets, hmac, webbrowser, threading
from datetime import datetime,timezone,timedelta
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
from settings import ROOT, PORT, HOST, PUBLIC, ORIGINS, STORE, DB, REVISION, LOCAL
N=21
CST=timezone(timedelta(hours=8))
def now():return datetime.now(CST)
def day():return now().date().isoformat()
def stamp():return now().isoformat(timespec='milliseconds')
def uid():return secrets.token_urlsafe(22)
def need(ok,msg='请检查输入',code=400):
    if not ok:raise Problem(msg,code)
def text(v,size=100,empty=False):
    need(isinstance(v,str) and len(v.strip())<=size and (empty or v.strip()),'请检查文字长度和必填字段')
    return v.strip()
def integer(v,lo=1,hi=999999):
    need(type(v) is int and lo<=v<=hi,f'请输入 {lo} 至 {hi} 的整数')
    return v
def pack(o):return json.dumps(o,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def rows(db,q,*args):return [dict(i) for i in db.execute(q,args)]
def one(db,q,*args):return next(iter(rows(db,q,*args)),{})
def connect():
    db=sqlite3.connect(DB,timeout=15)
    db.row_factory=sqlite3.Row
    db.execute('pragma foreign_keys=ON')
    return db
class Problem(Exception):
    def __init__(self,msg,code=400,fields=None):self.msg=msg;self.code=code;self.fields=fields or {}
def role(ctx,*allow):
    need(ctx['role'] in allow,'请使用正确的工作凭据登录',403)
    return ctx['role']
def key(name):
    f=STORE/(name+'.key')
    if not f.exists():
        with open(f,'x',encoding='ascii',opener=lambda p,flags:os.open(p,flags,0o600)) as out:out.write(uid())
    if len(f.read_text('ascii').strip())<20:raise SystemExit('岗位凭据文件异常，请由管理员从备份恢复')
    return f.read_text(encoding='ascii').strip()
class Server(ThreadingHTTPServer):
    daemon_threads=True
    allow_reuse_address=False

def run(app):
    STORE.mkdir(exist_ok=True,parents=True,mode=0o700)
    auth={k:key(k) for k in app.ROLES}
    if len(set(auth.values()))!=len(auth):raise SystemExit('不同岗位必须使用独立凭据')
    with connect() as db:
        db.execute('pragma journal_mode=wal')
        db.executescript('create table if not exists sessions(token text primary key, role text not null, expires integer not null);')
        app.init(db)
        db.execute('pragma user_version=9')
    db.close()
    failures={}
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def send(self,data,ct='application/json; charset=utf-8',code=200):
            if not isinstance(data,bytes):data=pack(data).encode()
            self.send_response(code)
            for name,val in [('Content-Type',ct),('Content-Length',str(len(data))),('Cache-Control','no-store'),('X-Content-Type-Options','nosniff'),('Referrer-Policy','no-referrer'),('X-Frame-Options','DENY'),('Content-Security-Policy',"default-src 'self'; img-src data: blob: 'self' https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline'; script-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")]:
                self.send_header(name,val)
            self.end_headers()
            self.wfile.write(data)
        def valid(self):
            host=self.headers.get('Host','')
            return host in ORIGINS and self.headers.get('Origin',ORIGINS[host])==ORIGINS[host]
        def do_GET(self):
            if not self.valid():return self.send({},code=403)
            path=urlsplit(self.path).path
            if path=='/health':
                try:
                    db=connect()
                    try:db.execute('select mid from members limit 1').fetchone()
                    finally:db.close()
                except sqlite3.Error:return self.send(dict(ok=False),code=503)
                return self.send(dict(project=N,ok=True,revision=REVISION))
            static={'/':('index.html','text/html; charset=utf-8'),'/style.css':('style.css','text/css'),'/app.js':('app.js','text/javascript; charset=utf-8'),'/core.js':('core.js','text/javascript; charset=utf-8')}
            for name in ('location.js','cashier.js','membership.js'):
                static['/'+name]=(name,'text/javascript; charset=utf-8')
            if path not in static:return self.send({},code=404)
            f,typ=static[path]
            self.send((ROOT/f).read_bytes(),typ)
        def do_POST(self):
            db=None
            try:
                need(self.valid() and self.headers.get_content_type()=='application/json','无效的来源',403)
                length=int(self.headers.get('Content-Length','0'))
                need(1<=length<=16384,'内容过长，请核对输入',413)
                a=json.loads(self.rfile.read(length))
                need(isinstance(a,dict))
                token=self.headers.get('X-Session','')[:200]
                db=connect()
                s=one(db,'select * from sessions where token=? and expires>?',token,int(time.time()))
                ctx={'role':s.get('role','guest'),'token':token}
                action=self.path.removeprefix('/api/')
                if action=='login':
                    t=time.time();ip=self.client_address[0]
                    fails=failures[ip]=[z for z in failures.get(ip,[]) if t-z<45]
                    need(len(fails)<12,'请稍后再试',429)
                    who=next((k for k,v in auth.items() if hmac.compare_digest(v.encode(),str(a.get('code','')).strip().encode())),None)
                    if who is None:fails.append(t);raise Problem('凭据无效，请向门店管理员核对本岗位凭据',403)
                    need(not a.get('area') or a['area']==who,'凭据与当前岗位不匹配，请核对后重试',403)
                    new=uid()
                    db.execute('delete from sessions where expires<?',(int(t),))
                    db.execute('insert into sessions values (?,?,?)',(new,who,int(t)+12*3600))
                    result=dict(role=who,token=new)
                elif action=='logout':
                    db.execute('delete from sessions where token=?',(token,));result={}
                elif action=='me':result={'role':ctx['role'],'revision':REVISION}
                else:
                    if action not in getattr(app,'READ',()):db.execute('begin immediate')
                    result=app.api(db,action,a,ctx)
                db.commit()
                self.send(result)
            except Problem as e:self.send(dict(error=e.msg,fields=e.fields),code=e.code)
            except (ValueError,KeyError,TypeError,OverflowError,IndexError,sqlite3.IntegrityError) as e:
                self.send(dict(error='数据不合法或重复，请核对必填项和编号'),code=422)
            except (ConnectionResetError,ConnectionAbortedError,BrokenPipeError):pass
            except Exception as e:
                print('Request error',type(e).__name__,traceback.extract_tb(e.__traceback__)[-1].lineno,flush=True)
                self.send(dict(error='服务暂不可用，请稍后重试并核对提交结果'),code=500)
            finally:
                if db is not None:db.close()
    http=Server((HOST,PORT),Handler)
    threading.Thread(target=app.worker,daemon=True).start()
    print('陶仙居熟客簿',PUBLIC or LOCAL,flush=True)
    print('岗位凭据由管理员在数据目录内分别保管。关闭本窗口可停止服务。',flush=True)
    if '--open' in sys.argv and not os.environ.get('SAIG_HEADLESS') and HOST in ('localhost','127.0.0.1','0.0.0.0'):
        webbrowser.open_new_tab(LOCAL+'/')
    http.serve_forever()
