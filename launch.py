# 双击启动。只在当前服务和当前目录匹配时复用。
from pathlib import Path
import os,sys,webbrowser,http.client,json,runpy
from settings import PORT as port, REVISION, LOCAL
n=21
entry='server.py'
root=Path(__file__).resolve().parent
os.chdir(root)
base='http://127.0.0.1:'+str(port)+'/'
def request(path):
    c=http.client.HTTPConnection('127.0.0.1',port,timeout=3)
    try:
        c.request('GET','/'+path)
        r=c.getresponse()
        if r.status!=200:raise ValueError()
        return r.read()
    finally:c.close()
def start():
    headless=bool(os.getenv('SAIG_HEADLESS')) or os.getenv('SAIG_NO_OPEN')=='1'
    try:
        index=request('')
        if index!=(root/'index.html').read_bytes():raise ValueError()
        if entry=='server.py':
            data=json.loads(request('health'))
            if not data.get('ok') or data.get('project')!=n:raise ValueError()
            if data.get('revision')!=REVISION:sys.exit('检测到旧版服务。请在使用结束后关闭本题旧窗口，再双击启动。')
    except ConnectionRefusedError:
        print(f'正在启动第 {n} 题，服务运行期间请保留此窗口。',flush=True)
        sys.argv=[entry]+([] if headless else ['--open'])
        runpy.run_path(str(root/entry),run_name='__main__')
        return
    except Exception:
        sys.exit(f'端口 {port} 已有其他服务或服务无响应。请检查原窗口后再启动。')
    print(f'第 {n} 题已运行，正在复用 {base}',flush=True)
    if not headless and not webbrowser.open_new_tab(LOCAL+'/'):
        sys.exit('请在浏览器打开 '+LOCAL)
    print('已核对独立会员入口')
if __name__=='__main__':start()
