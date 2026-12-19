"""Loyalty accounts and a consent-bound local inbox."""
import sys, time, re, sqlite3
import membership
from datetime import date, datetime, timedelta
from base import connect, run, role, one, rows, day, stamp, need, text, integer, uid

ROLES={'cashier':'收银员凭据','owner':'店主凭据'}
PURPOSES={
    'visit':'陶仙居鱼籽炸酱面 · 熟客到店礼。路过时欢迎到店，出示会员号，实付每满 1 元积 1 分。生日月有可用券时，原价满 20 元可减 5 元。',
    'points':'积分提醒 · 每 10 分可抵 1 元，结账时请出示会员号。可抵金额及变动请查看会员卡。'
}
COOLDOWN=timedelta(hours=24)
def init(db):
    membership.init(db)
    db.executescript("""
    create table if not exists members(mid text primary key,secret text unique,joined text,birthday text);
    create table if not exists grants(mid text,channel text,purpose text,v integer,allowed integer,changed text,primary key(mid,channel,purpose,v));
    create table if not exists orders(oid text primary key,mid text references members(mid),gross integer,used integer,paid integer,coupon text,earned integer,purchased text,registered text,refund text);
    create table if not exists ledger(mid text,oid text,kind text,points integer,posted text,primary key(oid,kind));
    create table if not exists tickets(code text primary key,mid text,yr integer,issued text,valid_until text,spent text,unique(mid,yr));
    create table if not exists tasks(id text primary key,mid text,channel text,purpose text,version integer,due real,state text,created text,delivered text,opened text);
    create table if not exists inbox(id text primary key,mid text,message text,delivered text,opened text);
    create table if not exists reviews(oid text primary key,reason text,before integer,after integer);
    create table if not exists followups(id text primary key,anchor text,reason text);
    create index if not exists task_history on tasks(mid,state,delivered);
    create index if not exists sales_history on orders(mid,purchased);
    create index if not exists ledger_member on ledger(mid);
    """)
def grant(db,mid,purpose):
    return one(db,"select * from grants where mid=? and channel='inbox' and purpose=? order by v desc limit 1",mid,purpose) or {'v':0,'allowed':0}
def contact(db,mid):
    pending=one(db,"select id from tasks where mid=? and state='queued' limit 1",mid)
    last=one(db,'select max(delivered) as sent from tasks where mid=?',mid)['sent']
    until=(datetime.fromisoformat(last)+COOLDOWN).isoformat(timespec='milliseconds') if last else ''
    return dict(pending=pending.get('id'),nextAt=until if until>stamp() else None)

def cancel(db,mid,reason,purpose=None):
    for job in rows(db,"select * from tasks where mid=? and state='queued'",mid):
        if purpose and job['purpose']!=purpose:continue
        db.execute("update tasks set state='cancelled' where id=?",(job['id'],))
        db.execute("insert into followups values(?,'',?) on conflict(id) do update set reason=excluded.reason",(job['id'],reason))

def dispatch(db):
    for j in rows(db,"select * from tasks where state='queued' and due<=?",time.time()):
        if one(db,'select state from tasks where id=?',j['id'])['state']!='queued':continue
        g=grant(db,j['mid'],j['purpose'])
        if contact(db,j['mid'])['nextAt']:
            cancel(db,j['mid'],'24 小时内已有送达')
            continue
        if not g['allowed'] or g['v']!=j['version'] or j['channel']!='inbox':
            db.execute("update tasks set state='blocked' where id=?",(j['id'],))
            continue
        when=stamp()
        db.execute("insert into inbox values(?,?,?,?,null)",(j['id'],j['mid'],PURPOSES[j['purpose']],when))
        db.execute("update tasks set delivered=?,state='delivered' where id=?",(when,j['id']))
        cancel(db,j['mid'],'24 小时内已有送达')
def worker():
    while True:
        db=connect()
        try:
            with db:
                db.execute('begin immediate')
                dispatch(db)
        except sqlite3.OperationalError:
            print('Database busy, retrying delivery',flush=True)
        finally:db.close()
        time.sleep(.35)
def balance(db,mid):
    return one(db,'select coalesce(sum(points),0) as n from ledger where mid=?',mid)['n']
def member(db,mid):
    m=one(db,'select mid,joined,birthday from members where mid=?',mid)
    need(m,'未找到会员',404)
    return m
def issue(db,mid,today):
    m=member(db,mid)
    if m['birthday'] and m['birthday'][:2]==today[5:7]:
        db.execute('insert or ignore into tickets values(?,?,?,?,?,null)',('Q'+uid()[:9],mid,int(today[:4]),today,today[:7]+'-'+str(__import__('calendar').monthrange(int(today[:4]),int(today[5:7]))[1])))
def card(db,mid):
    m=member(db,mid)
    issue(db,mid,day())
    return dict(**m,shop=membership.location(db),backup=bool(one(db,'select mid from backups where mid=?',mid)),today=day(),balance=balance(db,mid),grants={k:grant(db,mid,k) for k in PURPOSES},
        purchases=rows(db,'select oid,gross,used,paid,earned,coupon,registered,refund,reason from orders left join reviews using(oid) where mid=? order by orders.rowid desc',mid),
        ledger=rows(db,'select * from ledger where mid=? order by rowid desc',mid),
        tickets=rows(db,'select * from tickets where mid=? order by yr desc',mid),
        inbox=rows(db,'select inbox.*,purpose from inbox join tasks using(id) where inbox.mid=? order by inbox.rowid desc',mid))
def create_order(db,a,mid):
    oid=a.get('oid','')
    gross,used,coupon=a.get('gross'),a.get('used',0),a.get('coupon','')
    issues={}
    if not isinstance(oid,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,35}',oid):
        issues['oid']='请填写 1 至 35 位字母、数字、下划线或短横线'
    if type(gross) is not int or not 1<=gross<=9999999:
        issues['gross']='请填 0.01 至 99999.99 元，最多两位小数'
    if type(used) is not int or not 0<=used<=999990 or used%10:
        issues['used']='请输入非负整十分，不使用请填 0'
    if not isinstance(coupon,str) or len(coupon)>30:issues['ticket']='请刷新后重新选择本人的券'
    membership.check(issues)
    old=one(db,'select * from orders where oid=?',oid)
    if old:
        if [old[k] for k in ['mid','gross','used','coupon']]!=[mid,gross,used,coupon]:
            membership.check({'oid':'该单号已占用，请核对原单或换新单号'},409)
        return dict(order=old,replay=True)
    if used>max(0,balance(db,mid)):issues['used']='余额不足，请减少抵扣积分或填 0'
    paid=gross-used*10-(500 if coupon else 0)
    if paid<=0:issues.setdefault('used','请减少抵扣，实付须大于零')
    if coupon and gross<2000:issues['gross']='生日券满 20 元可用，请核对原价或取消勾选'
    membership.check(issues)
    if coupon:
        valid=db.execute('update tickets set spent=? where code=? and mid=? and issued<=? and valid_until>=? and spent is null',(oid,coupon,mid,day(),day())).rowcount
        if not valid:membership.check({'ticket':'券不属于当前会员、已过期或已使用。请刷新后重新核对。'},409)
    earned=paid//100
    t=stamp()
    db.execute('insert into orders values(?,?,?,?,?,?,?,?,?,null)',(oid,mid,gross,used,paid,coupon,earned,t[:10],t))
    if used:db.execute('insert into ledger values(?,?,?,?,?)',(mid,oid,'抵扣',-used,t))
    db.execute('insert into ledger values(?,?,?,?,?)',(mid,oid,'消费',earned,t))
    cancel(db,mid,"已新增消费，需重新核对")
    return dict(order=one(db,'select * from orders where oid=?',oid),replay=False)
def sale_view(db,mid='',oid=''):
    # Only the presented card or a single receipt, never a store-wide listing.
    orders=[]
    if oid:
        orders=rows(db,'''select orders.*,reason,before,after from orders
            left join reviews using(oid) where oid=?''',oid)
        if not orders or (mid and orders[0]['mid']!=mid):
            membership.check({'lookup':'未找到匹配订单，请核对完整单号和大小写'},404)
        mid=orders[0]['mid']
    if not mid:return dict(people=[],orders=[])
    if not one(db,'select mid from members where mid=?',mid):
        membership.check({'lookupMid':'会员号不存在，请核对顾客卡面 9 位编号和大小写'},404)
    issue(db,mid,day())
    ticket=one(db,'select code from tickets where mid=? and spent is null and issued<=? and valid_until>=?',mid,day(),day())
    return dict(people=[dict(mid=mid,balance=balance(db,mid),ticket=ticket.get('code',''))],orders=orders)

def refund(db,a):
    order=one(db,'select * from orders where oid=?',a['oid'])
    need(order,'订单不存在',404)
    mid=order['mid']
    need(a.get('mid')==mid and a.get('paid')==order['paid'],'会员号或实付不符，请重新核对原单',409)
    reason=a.get('reason')
    need(reason in ('错记会员','金额有误','重复记账','取消消费'),'请选择退款原因')
    if order['refund']:
        return dict(refunded=order['oid'],replay=True)
    before=balance(db,mid)
    need(a.get('balance')==before,'积分已变化，请刷新后重新复核',409)
    delta=order['used']-order['earned']
    t=stamp()
    db.execute('update orders set refund=? where oid=?',(t,order['oid']))
    db.execute('insert into ledger values(?,?,?,?,?)',(mid,order['oid'],'退款冲回',delta,t))
    db.execute('insert into reviews values(?,?,?,?)',(order['oid'],reason,before,before+delta))
    cancel(db,mid,'发生退款，需重新核对')
    return dict(refunded=order['oid'],replay=False)

def period(db,mid,start,end):
    return rows(db,'''select oid,purchased,registered,gross,paid,used,earned,coupon,refund,reason
        from orders left join reviews using(oid)
        where mid=? and purchased between ? and ? order by orders.rowid''',mid,start,end)

def summary(db,a):
    start=a.get('start',day()[:8]+'01')
    end=a.get('end',day())
    errors={}
    for key,value in (('from',start),('to',end)):
        try:
            if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',value):raise ValueError
            date.fromisoformat(value)
        except ValueError:errors[key]='请选择有效日期'
    if not errors and start>end:errors['to']='截止日期须晚于或等于开始日期'
    membership.check(errors)
    members=rows(db,'select mid from members order by rowid')
    count=repeat=0
    for m in members:
        m['bills']=period(db,m['mid'],start,end)
        m['orders']=[b['oid'] for b in m['bills'] if not b['refund'] and b['paid']>0]
        m.update(contact(db,m['mid']))
        m['versions']={k:grant(db,m['mid'],k)['v'] for k in PURPOSES}
        count+=int(len(m['orders'])>=1);repeat+=int(len(m['orders'])>=2)
        m['allow']=[k for k in PURPOSES if grant(db,m['mid'],k)['allowed']]
    totals=one(db,'''select count(*) as orders, coalesce(sum(paid),0) as paid
                       from orders where purchased between ? and ? and refund is null and paid>0''',start,end)
    refunded=one(db,'select count(*) as n from orders where purchased between ? and ? and refund is not null',start,end)['n']
    tasks=rows(db,'''select tasks.*,anchor,reason,
        (select oid from orders where orders.mid=tasks.mid and registered>tasks.delivered
        and refund is null and paid>0 order by registered limit 1) as returned
        from tasks left join followups using(id) order by tasks.rowid desc limit 60''')
    return dict(start=start,end=end,count=count,repeat=repeat,paid=totals['paid'],orders=totals['orders'],refunded=refunded,rate=f'{repeat/count*100:.1f}%' if count else '暂无样本',members=members,
        tasks=tasks,templates=PURPOSES,shop=membership.location(db))
def api(db,action,a,ctx):
    if action=='location':return membership.location(db)
    if action=='publish':
        role(ctx,'owner')
        return membership.publish(db,a)
    if action in ('join','card','backup','recover','allow','revoke','revokeAll','birthday','open'):
        role(ctx,'guest')
        mid=membership.identity(db,action,a,ctx['token'],PURPOSES)
        if action=='birthday':
            b=a.get('birthday','')
            try:
                if not isinstance(b,str) or not re.fullmatch('[0-9]{2}-[0-9]{2}',b):raise ValueError
                date.fromisoformat('2000-'+b)
            except ValueError:membership.check({'birth':'请按 MM-DD 填写有效月日，例如 02-29'})
            need(not member(db,mid)['birthday'] or member(db,mid)['birthday']==b,'已设置生日，不能再次更改')
            db.execute('update members set birthday=? where mid=?',(b,mid))
        if action=='revokeAll':
            for purpose in PURPOSES:
                current=grant(db,mid,purpose)
                if current['allowed']:
                    db.execute('insert into grants values(?,?,?,?,?,?)',(mid,'inbox',purpose,current['v']+1,0,stamp()))
            cancel(db,mid,'已全部退订')
        if action in ('allow','revoke'):
            purpose=a.get('purpose')
            need(purpose in PURPOSES and a.get('channel')=='inbox','仅提供已选择的站内信用途')
            g=grant(db,mid,purpose)
            need(g['v']==a.get('version'),'授权状态已变化，请先刷新',409)
            allowed=int(action=='allow')
            if allowed!=g['allowed']:
                db.execute('insert into grants values(?,?,?,?,?,?)',(mid,'inbox',purpose,g['v']+1,allowed,stamp()))
                if not allowed:cancel(db,mid,'顾客已退订',purpose)
        if action=='open':
            ts=stamp()
            need(db.execute('update inbox set opened=coalesce(opened,?) where mid=? and id=?',(ts,mid,a['id'])).rowcount,'这封信不属于当前账户',403)
            db.execute("update tasks set state='read',opened=coalesce(opened,?) where id=? and mid=?",(ts,a['id'],mid))
        return card(db,mid)
    if action in ('sales','order','refund'):
        role(ctx,'cashier')
        if action=='sales':
            errors={}
            if 'mid' in a and not re.fullmatch(r'M[A-Za-z0-9_-]{8}',str(a['mid'])):errors['lookupMid']='请输入完整的 9 位会员号'
            if 'oid' in a and not re.fullmatch(r'[A-Za-z0-9_-]{1,35}',str(a['oid'])):errors['lookup']='请按收据输入完整消费单号'
            membership.check(errors)
        result={}
        if action=='order':
            mid=member(db,a['mid'])['mid']
            result=create_order(db,a,mid)
        if action=='refund':result=refund(db,a)
        return {**sale_view(db,a.get('mid',''),a.get('oid','')),**result}
    role(ctx,'owner')
    need(action in ('stats','schedule','cancel'),'操作不存在',404)
    if action=='cancel':
        job=one(db,'select * from tasks where id=?',a['id'])
        need(job and job['state']=='queued','任务已处理，请刷新核对',409)
        cancel(db,job['mid'],'店主取消预约',job['purpose'])
    if action=='schedule':
        need(set(a)<=set('id mid channel purpose delay start end version anchor'.split())
             and isinstance(a.get('mid'),str),'仅支持单个会员、单个用途的站内预约')
        mid=member(db,a['mid'])['mid'];purpose=a['purpose']
        need(purpose in PURPOSES and a.get('channel')=='inbox','请使用受支持的站内信渠道')
        delay=integer(a['delay'],1,3600)
        g=grant(db,mid,purpose);job=text(a['id'],50)
        existing=one(db,'select * from tasks where id=?',job)
        if existing:need(existing['mid']==mid and existing['purpose']==purpose,'任务号已占用',409)
        else:
            state='queued' if g['allowed'] else 'blocked'
            start,end=a.get('start') or day()[:8]+'01',a.get('end') or day()
            valid=[b['oid'] for b in period(db,mid,start,end) if not b['refund'] and b['paid']>0]
            anchor=valid[0] if len(valid)==1 else ''
            if g['allowed']:
                need(a.get('version',g['v'])==g['v'],'授权已更新，请刷新后确认',409)
                need(a.get('anchor',anchor)==anchor,'消费记录已变化，请刷新后重新选择',409)
                limit=contact(db,mid)
                need(not limit['pending'],'已有待投递提醒，请勿重复预约',409)
                need(not limit['nextAt'],'24 小时内已送达过提醒，请勿重复打扰',409)
            db.execute("insert into followups values(?,?,?)",(job,anchor,''))
            db.execute('insert into tasks values(?,?,?,?,?,?,?,?,null,null)',(job,mid,'inbox',purpose,g['v'],time.time()+delay,state,stamp()))
        return dict(**summary(db,a),job=one(db,'select * from tasks where id=?',job))
    return summary(db,a)

if __name__=='__main__':run(sys.modules[__name__])
