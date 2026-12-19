"""Device access, recovery and the single public business location."""
import hashlib
import re
import math
from base import Problem, one, need, stamp, uid

def init(db):
    db.executescript("""
    create table if not exists backups(mid text primary key, digest text unique, changed text);
    create table if not exists retired(secret text primary key);
    create table if not exists shop(id integer primary key check(id=1), address text, lat real, lon real, revision integer);
    insert or ignore into shop values(1,'',null,null,0);
    """)

def check(fields,code=400):
    if fields:raise Problem(next(iter(fields.values())),code,fields)

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

def identity(db,action,a,token,purposes):
    need(re.fullmatch('[a-f0-9]{64}',token),'本机会员凭据失效，请使用找回码恢复会员卡',403)
    secret=digest(token)
    m=one(db,'select mid from members where secret=?',secret)
    if action=='recover':
        mid,key=a.get('mid',''),a.get('key','')
        errors={}
        if not isinstance(mid,str) or not re.fullmatch(r'M[A-Za-z0-9_-]{8}',mid):
            errors['recoverMid']='请填写 M 开头的 9 位会员号，注意大小写'
        if not isinstance(key,str) or not re.fullmatch(r'[0-9a-f]{32}',key):
            errors['recoverKey']='请填写完整的 32 位找回码'
        check(errors)
        need(not m and not one(db,'select 1 from retired where secret=?',secret),'请在未登录的新设备找回',409)
        found=one(db,'select secret from members join backups using(mid) where mid=? and digest=?',mid,digest(key))
        if not found:check({'recoverKey':'卡号与找回码不匹配，或该码已失效。请核对最新备份。'},403)
        db.execute('insert into retired values(?)',(found['secret'],))
        db.execute('update members set secret=? where mid=?',(secret,mid))
        db.execute('delete from backups where mid=?',(mid,))
        return mid
    if action=='join' and not m:
        need(not one(db,'select 1 from retired where secret=?',secret),'此设备已移交会员卡，请重新找回或使用新设备领卡',403)
        opt=a.get('opt',[])
        need(isinstance(opt,list) and len(opt)<=2 and all(isinstance(k,str) and k in purposes for k in opt),'仅可选择到店提醒、积分提醒，也可都不选')
        m=dict(mid='M'+uid()[:8])
        db.execute('insert into members values(?,?,?,null)',(m['mid'],secret,stamp()))
        for k in set(opt):
            db.execute("insert into grants values(?,'inbox',?,1,1,?)",(m['mid'],k,stamp()))
    need(m,'本设备没有有效会员卡，请使用最新备份找回',403)
    if action=='backup':
        key=a.get('key','')
        need(isinstance(key,str) and re.fullmatch(r'[0-9a-f]{32}',key),'找回码生成失败，请重新生成')
        db.execute('insert into backups values(?,?,?) on conflict(mid) do update set digest=excluded.digest,changed=excluded.changed',
                   (m['mid'],digest(key),stamp()))
    return m['mid']

def location(db):
    return one(db,'select address,lat,lon,revision from shop where id=1')

def publish(db,a):
    errors={}
    if a.get('clear') is True:
        address,lat,lon='',None,None
    else:
        address=a.get('address')
        lat,lon=a.get('lat'),a.get('lon')
        if not isinstance(address,str) or not 2<=len(address.strip())<=100:
            errors['address']='请填写 2 至 100 个字的公开营业地址'
        for field,value,limit in [('lat',lat,85.051128),('lon',lon,180)]:
            if type(value) not in (float,int) or not -limit<=value<=limit or not math.isfinite(value):
                errors[field]=f'请输入 -{limit} 至 {limit} 的十进制度数'
        if a.get('confirmed') is not True:errors['confirmed']='请先核对营业点，并确认允许顾客查看'
        check(errors)
    changed=db.execute('update shop set address=?,lat=?,lon=?,revision=revision+1 where id=1 and revision=?',
                       (address.strip(),lat,lon,a.get('revision'))).rowcount
    need(changed,'另一位店主已更新地址。请关闭位置窗口，刷新后重新核对。',409)
    return location(db)
