
'use strict'
const labels={visit:'到店提醒',points:'积分提醒'},stateNames={blocked:'未授权 · 已拦截',cancelled:'已撤销',queued:'等待投递',delivered:'已投递',read:'已阅读'}
const purposeSelect=()=>`<label>用途<select id="purpose"><option value="visit">到店提醒</option><option value="points">积分提醒</option></select></label>`
const time=s=>E(s?.slice(5,19).replace('T',' ')||'—')
const title={owner:'店主',cashier:'收银员'}
const whoami=['owner','cashier'].includes(area)?area:'customer'
function entries(){
 $('#tabs').innerHTML=Object.entries({customer:'会员卡',cashier:'收银台',owner:'店主看板'}).map(([id,t])=>`<a class="btn ${id===whoami?'':'ghost'}" href="/?view=${id}">${t}</a>`).join('')
 $('#status').textContent=({customer:'顾客',cashier:'收银员',owner:'店主'}[whoami]||'访客')
 for(const a of all('#tabs a'))if(a.search==='?view='+whoami)a.setAttribute('aria-current','page')
 else {a.target='_blank';a.rel='noopener';a.title='进入独立岗位页面'}
}
const guestKey='member-8621'
let live,checking=false
function watch(action,data,view,render){
 const snapshot={...view};for(const k of ['job','order','replay',...(action==='sales'?['refunded']:[])])delete snapshot[k]
 live={action,data,render,snapshot:JSON.stringify(snapshot)}
 $('#sync').hidden=true
}
async function sync(){
 const prev=live
 if(!prev||checking||activeActions||document.hidden||$('dialog[open]'))return
 checking=true
 try{
  const next=await api(prev.action,prev.data)
  if(prev!==live||activeActions||$('dialog[open]'))return
  $('#sync').hidden=true
  if(JSON.stringify(next)!==prev.snapshot){
   const el=document.activeElement,focus=el.id,top=scrollY
   const caret=el.selectionStart
   const expanded=all('.stub[open]').map(e=>e.dataset.oid)
   prev.render(next)
   const node=focus&&document.getElementById(focus)
   if(node){node.focus({preventScroll:true});if(caret!=null&&node.type==='text')node.setSelectionRange(caret,caret)}
   all('.stub').forEach(e=>e.open=expanded.includes(e.dataset.oid))
   window.scrollTo(0,top)
  }
 }catch(e){
  if(prev===live){
   if(e.status===403){live=null;location.reload();return}
   $('#sync').hidden=false
   $('#sync').textContent=e.status===403?'当前凭据已失效，请刷新后重新登录或找回会员卡。':'暂时无法同步，正在重连。请先核对记录再重试。'
  }
 }finally{checking=false}
}
setInterval(sync,2500)
document.addEventListener('visibilitychange',sync)
function welcome(){
 $('#main').innerHTML=`<div class="welcome"><section class="box stack"><div><small>陶仙居鱼籽炸酱面　/　街坊熟客卡</small>
 <h1>自愿领卡</h1><p>无需姓名和手机号。领卡后，本店记录消费和权益，本机浏览器保存随机会员凭据。</p></div>
 <div><h3>站内提醒 <small>可选，默认关闭</small></h3>
 <label class="opt"><input type="checkbox" value="visit" autocomplete="off"><span>同意接收到店提醒<small>店内活动与到店权益</small></span></label>
 <label class="opt"><input type="checkbox" value="points" autocomplete="off"><span>同意接收积分提醒<small>积分抵扣与查账提示</small></span></label></div>
 <small>不勾选也能领卡。两项合计每 24 小时最多一条，可随时一键退订。</small>
 <button id="join">自愿加入会员</button><div class="spread"><button id="recover" class="ghost tiny">已有卡？找回会员卡</button><button id="visitShop" class="ghost tiny">查找门店</button></div><small>共享设备请用独立浏览器账户。领卡后请备份找回码。</small></section>
 <section class="hero stack loyalty"><small>会员权益　/　到店出示会员号</small><div><h1>回头吃面，攒分抵钱</h1><p>实付每满 1 元积 1 分，10 分抵 1 元。</p></div>
 <div class="paper"><b>生日月减 5 元</b><span>选填生日，原价满 20 元可用</span></div></section></div>`
 click('#join',join);click('#recover',recovery);click('#visitShop',()=>openMap(false))
}
function customer(m){
 const birth=$('#birth')?.value||''
 watch('card',{},m,customer)
 const credit=Math.max(0,Math.floor(m.balance/10))
 const ticket=m.tickets.find(x=>!x.spent&&x.valid_until>=m.today)
 const prefs=Object.values(m.grants).filter(g=>g.allowed)
 const purchases=m.purchases||[]
 const last=purchases[0]
 $('#main').innerHTML=`<div class="stack cardHome"><section class="hero loyalty stack"><div class="spread"><small>结账时向收银员出示会员号</small><button id="refresh" class="ghost tiny">刷新权益</button></div>
 <div class="spread"><p class="memberNo" id="cardNumber">${E(m.mid)}</p><h1>${m.balance} 积分</h1></div>
 <div class="paper"><b>积分可抵 ${yuan(credit*100)}</b><span>${ticket?'生日券可用 · 满 20 减 5':m.birthday?'当前无可用生日券':'设置生日可领生日月券'}</span></div>
 <small>${m.balance<0?'退款冲回后为负，后续积分先补足余额':'满 1 元积 1 分 · 10 分抵 1 元 · 须有实付'}</small></section>
 ${last?`<div class="box latest"><div class="spread"><b>${last.refund?'最近一单已退 '+yuan(last.paid):'最近实付 '+yuan(last.paid)}</b><span>${last.refund?(last.reason||'积分已冲回'):'新增 '+last.earned+' 分'}</span></div><small>${time(last.registered)}　${E(last.oid)}　${last.used?'抵扣 '+last.used+' 分':''} ${last.coupon?'生日券已核销':''}</small></div>`:''}
 <div class="row cardActions"><button id="toBirthday" class="ghost">生日券</button><button id="toInbox" class="ghost">收件箱 · 未读 ${m.inbox.filter(x=>!x.opened).length}</button><button id="toLedger" class="ghost">查积分流水</button></div>
 <div class="spread cardTools"><button id="backup" class="ghost tiny">${m.backup?'会员卡备份 · 已生成':'会员卡备份 · 未备份'}</button><button id="visitShop" class="ghost tiny">查找门店</button></div>
 <div class="pair"><div class="stack"><section class="box stack"><div class="spread"><h2>提醒偏好</h2><span class="pill">${prefs.length?'已订阅 '+prefs.length+' 项':'全部关闭'}</span></div>
 <small>仅站内收件，每 24 小时最多一条。退订会取消对应预约，保留权益和历史消息。</small>
 ${Object.entries(labels).map(([k,t])=>`<div class="spread"><div><b>${t}</b><p>${m.grants[k].allowed?'已订阅':'未订阅'}</p></div><button class="${m.grants[k].allowed?'':'ghost'}" id="${k}">${m.grants[k].allowed?'一键退订':'同意接收'}${t}</button></div>`).join('')}${Object.values(m.grants).some(g=>g.allowed)?'<button class="ghost" id="revokeAll">一键退订全部站内信</button>':''}</section>
 <section class="box stack"><div class="spread"><h2 tabindex="-1" id="inboxHeading">活动与积分通知</h2><button class="tiny ghost" id="inbox">查收站内信</button></div><div id="messages">${m.inbox.map((v,i)=>`<div class="light"><b>${v.opened?'已读':'未读'} · ${time(v.delivered)}</b>${v.opened?`<p>${E(v.message)}</p>${v.purpose==='visit'?`<button class="tiny ghost" id="store${i}">查看门店与导航</button>`:''}`:`<button class="tiny" id="read${i}">打开消息</button>`}</div>`).join('')||'<p>未收到消息</p>'}</div></section></div>
 <div class="stack"><section class="box stack"><h2 tabindex="-1" id="birthdayHeading">生日月有礼</h2>
 ${m.birthday?`<small>已设定生日月日 ${m.birthday}。每年生日月自动发一张。</small>`:`<div class="bar">${field('birth','生日月日 · 选填',birth,'text','placeholder="例 12-18" maxlength="5"')}<button id="birthday">保存月日</button></div><small>仅记录月日，保存后不可修改。本店今日 ${m.today}。</small>`}
 ${m.tickets.map(t=>`<div class="light"><h3>满 20 元减 5 元</h3><p>${t.spent?'已核销 · '+E(t.spent):t.valid_until<m.today?'已过期':'可用 · '+E(t.code)}</p><small>有效至 ${t.valid_until}，退款后不返券</small></div>`).join('')}</section>
 <section class="box stack"><h2 tabindex="-1" id="ledgerHeading">消费与积分流水</h2>
 ${purchases.map(x=>`<details class="stub" data-oid="${E(x.oid)}"><summary>${E(x.oid)}　${x.refund?'已全退':'实付 '+yuan(x.paid)}</summary><p>原价 ${yuan(x.gross)} − 积分 ${yuan(x.used*10)} − 生日券 ${yuan(x.coupon?500:0)} = ${yuan(x.paid)}</p><small>原单新增 ${x.earned} 分，抵扣 ${x.used} 分${x.refund?'。已全退（'+E(x.reason||'历史退款')+'），冲回新增并退还已抵积分，原券不返还。':''}</small></details>`).join('')}${m.ledger.length?table(['单号','事项','变动','时间'],m.ledger.map(l=>[E(l.oid),l.kind,(l.points>=0?'+':'')+l.points,time(l.posted)])):'<p>还没有消费记录。</p>'}</section></div></div></div>`
 click('#backup',()=>backupCard(m));click('#visitShop',()=>openMap(false))
 m.inbox.forEach((v,i)=>click('#store'+i,()=>openMap(false)))
 const jump=id=>{const h=$('#'+id+'Heading');h.focus({preventScroll:true});h.scrollIntoView({block:'center'})}
 for(const id of ['Birthday','Inbox','Ledger'])click('#to'+id,async()=>{if(id!=='Birthday')customer(await api('card'));jump(id.toLowerCase())})
 const reload=async()=>{customer(await api('card'));say('已按当前会员号更新。')}
 click('#refresh',reload);click('#inbox',reload)
 for(let key in labels)click('#'+key,async()=>{
  let g=m.grants[key]
  customer(await api(g.allowed?'revoke':'allow',{channel:'inbox',purpose:key,version:g.v}))
  say(g.allowed?'已退订，未投递任务已取消。':'已同意接收该用途的站内信。')
 })
 click('#revokeAll',async()=>{customer(await api('revokeAll'));say('站内提醒已全部退订，会员权益保留。')})
 click('#birthday',async()=>{
  const b=take('birth')
  if(!/^\d\d-\d\d$/.test(b)||!Number.isFinite(Date.parse('2000-'+b))||new Date('2000-'+b).toISOString().slice(5,10)!==b)return issues({birth:'请按 MM-DD 填写有效月日，例如 02-29'})
  customer(await api('birthday',{birthday:take('birth')}));jump('birthday');say('生日已保存，符合条件的券会在这里显示。')})
 m.inbox.forEach((v,i)=>click('#read'+i,async()=>{customer(await api('open',{id:v.id}));jump('inbox')}))
}
function choose(people,selected,caption='会员号'){
 return `<label>${caption}<select id="mid">${people.map(m=>`<option ${m.mid===selected?'selected':''}>${E(m.mid)}</option>`).join('')}</select></label>`
}
function owner(v,state={}){
 const groups=[['消费会员',v.count],['消费一次',v.count-v.repeat],['复购会员',v.repeat],['尚未消费',v.members.length-v.count]]
 let taskId=uid()
 let group=state.group??0
 const range={start:v.start,end:v.end}
 const filtered=(m,i=group)=>i===null||[m.orders.length>0,m.orders.length===1,m.orders.length>=2,!m.orders.length][i]
 const sum=m=>m.bills.reduce((n,b)=>n+(b.refund?0:b.paid),0)
 const once=m=>m.orders.length===1&&m.allow.includes('visit')&&!m.pending&&!m.nextAt
 const member=()=>v.members.find(m=>m.mid===$('#mid')?.value)
 const keep=()=>({group,mid:member()?.mid,purpose:$('#purpose')?.value,delay:$('#delay')?.value,from:take('from'),to:take('to')})
 const update=next=>owner(next,keep())
 watch('stats',range,v,update)
 $('#main').innerHTML=`<div class="stack">
 <section class="hero spread overview"><div><small>门店复购率　/　${v.start} 至 ${v.end}</small><h1>${v.rate}</h1><p>复购 ${v.repeat} 人 ÷ 消费 ${v.count} 人</p></div>
 <div><b>有 ${v.members.filter(once).length} 位单次消费会员可提醒</b><p>从有效订单核对，再单独预约到店提醒。</p></div><div class="stack"><button class="ghost tiny" id="refresh">刷新看板</button><button class="ghost tiny" id="shopSettings">${v.shop.address?'管理营业点':'设置营业点'}</button></div></section>
 <div class="summaryBand">${groups.map(([label,num],i)=>`<button class="ghost" data-cohort="${i}"><b>${num} 人</b><span>${label}${i===0?' · 分母':i===2?' · 分子':''}</span></button>`).join('')}</div>
 <div class="cols"><section class="box stack"><div class="spread"><h2>核对有效消费</h2><button class="ghost tiny" id="allPeople">全部会员</button></div>
 <div id="evidence">有效 ${v.orders} 笔 · 实付 ${yuan(v.paid)} · 已排除全退 ${v.refunded} 笔</div>
 <div class="bar">${field('from','开始日期',state.from??v.start,'date')}${field('to','截止日期',state.to??v.end,'date')}<button id="stats">按日期查询</button></div>
 <small>北京时间，含起止日。实付大于零且未全退，按会员去重。分组只筛选下方名单。</small>
 <b id="sample"></b>
 ${table(['会员','有效笔数','有效实付','到店提醒'],v.members.map((m,i)=>[`<button class="ghost tiny" data-person="${i}">${E(m.mid)} ›</button>`,m.orders.length,yuan(sum(m)),!m.allow.includes('visit')?'未授权':m.pending?'待投递':m.nextAt?'已提醒':'可预约']))}
 <div class="light" id="detail"></div></section>
 <section class="box stack" id="target"><h2>单人站内提醒</h2>
 ${v.members.length?`<div id="choose"></div><div class="pair fields">${purposeSelect()}${field('delay','延迟秒数',state.delay??'5','number','min="1" max="3600"')}</div>
 <div id="grant" role="status"></div><div class="light" id="preview"></div><button id="queue">预约发送站内信</button>`:'<p>等待会员自愿加入。</p>'}
 <small>两种用途共用 24 小时间隔，同一会员仅一条待发。退订对应提醒、新消费或全退会取消预约。到期复查授权。</small></section></div>
 <section class="box stack"><h2>站内提醒记录</h2><small>全时段最近 60 条。送达后的下一笔有效订单仅供复核，不能据此判断到店原因。</small>
 ${table(['会员 / 关联单','用途','状态','创建','送达','已读','后续有效单 / 操作'],v.tasks.map((j,i)=>[E(j.mid)+'<br><small>'+E(j.anchor||'—')+'</small>',labels[j.purpose]+' v'+j.version,stateNames[j.state]+(j.state==='queued'?'<br><small>预计 '+time(new Date((j.due+28800)*1000).toISOString())+'</small>':'')+(j.reason?'<br><small>'+E(j.reason)+'</small>':''),time(j.created),time(j.delivered),time(j.opened),j.state==='queued'?`<button id="cancel${i}" class="ghost">取消预约</button>`:E(j.returned||'—')]))}</section></div>`
 click('#shopSettings',()=>openMap(true))
 if($('#purpose'))$('#purpose').value=state.purpose||'visit'
 function status(){
  const m=member()
  all('[data-person]').forEach(b=>b.setAttribute('aria-pressed',String(v.members[b.dataset.person]===m)))
  $('#detail').innerHTML=m?`<div class="spread"><b>${E(m.mid)} · ${m.orders.length} 笔有效</b><span>${m.orders.length>=2?'计入分子和分母':m.orders.length?'仅计入分母':'未计入分母'}</span></div>
  ${m.bills.map(b=>`<div class="bill"><div class="spread"><b>${E(b.oid)}</b><b>${b.refund?'全退剔除':'有效实付'} ${yuan(b.paid)}</b></div><small>${time(b.registered)} · 原价 ${yuan(b.gross)} · 抵 ${b.used} 分 · 券减 ${b.coupon?5:0} 元${b.refund?' · '+E(b.reason||'历史退款')+' '+time(b.refund):' · 新增 '+b.earned+' 分'}</small></div>`).join('')||'<p>该时段无订单。</p>'}
  <button class="tiny ghost" id="toTarget">查看此人提醒权限</button>`:'此分组暂无会员。可查看全部会员或更换日期。'
  if(!$('#queue'))return
  if(m)$('#toTarget').onclick=()=>$('#target').scrollIntoView({block:'center'})
  const k=take('purpose')
  const reason=!m?'请先选择有会员的分组':!m.allow.includes(k)?'顾客未订阅此类提醒':m.pending?'已有预约，等待投递':m.nextAt?'已送达，'+time(m.nextAt)+' 后可再次预约':!Number.isInteger(+take('delay'))||+take('delay')<1||+take('delay')>3600?'请输入 1 至 3600 秒的整数':''
  $('#grant').textContent=reason||'顾客已同意 · '+(m.orders.length===1?'关联单号 '+m.orders[0]:'仅向 '+m.mid+' 投递')
  $('#preview').textContent=v.templates[k]+(k==='visit'&&v.shop.address?' 顾客可另查门店位置。':'')
  $('#queue').disabled=!!reason&&!reason.includes('整数')
  $('#queue').textContent=m?'预约发送给 '+m.mid:'预约发送站内信'
 }
 function filter(g,selected){
  group=g
  const people=v.members.filter(m=>filtered(m))
  all('#evidence ~ .scroll tbody tr').forEach((r,i)=>r.hidden=!filtered(v.members[i]))
  all('[data-cohort]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.cohort===group)))
  $('#sample').textContent=(g===null?'全部会员':groups[g][0])+' · '+people.length+' 人　点击会员号查看原单'
  if($('#choose')){
   $('#choose').innerHTML=choose(people,selected||people.find(once)?.mid,'收件会员 · 当前分组')
   $('#mid').onchange=()=>{taskId=uid();status()}
  }
  status()
 }
 all('[data-person]').forEach(b=>b.onclick=()=>{$('#mid').value=v.members[b.dataset.person].mid;status();$('#detail').scrollIntoView({block:'nearest'})})
 all('[data-cohort]').forEach(b=>b.onclick=()=>filter(+b.dataset.cohort))
 $('#allPeople').onclick=()=>filter(null)
 if((!('group' in state)&&!v.count)||(state.mid&&!v.members.some(m=>filtered(m)&&m.mid===state.mid)))group=null
 if(state.group===null)group=null
 filter(group,state.mid)
 click('#stats',async()=>{const errs={}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(take('from')))errs.from='请选择开始日期'
  if(!/^\d{4}-\d{2}-\d{2}$/.test(take('to')))errs.to='请选择截止日期'
  if(take('from')&&take('to')&&take('from')>take('to'))errs.to='截止日期须晚于或等于开始日期'
  if(issues(errs))return;
  owner(await api('stats',{start:take('from'),end:take('to')}))})
 click('#refresh',async()=>update(await api('stats',range)))
 v.tasks.forEach((j,i)=>click('#cancel'+i,async()=>update(await api('cancel',{...range,id:j.id}))))
 if($('#queue')){
  $('#purpose').onchange=()=>{taskId=uid();status()};$('#delay').oninput=status
  click('#queue',async()=>{
   if(!/^\d+$/.test(take('delay'))||+take('delay')<1||+take('delay')>3600)return issues({delay:'请输入 1 至 3600 秒的整数'})
   const m=member(),purpose=take('purpose')
   const next=await api('schedule',{...range,id:taskId,mid:m.mid,channel:'inbox',purpose,delay:+take('delay'),version:m.versions[purpose],anchor:m.orders.length===1?m.orders[0]:''})
   update(next);say(stateNames[next.job.state]+'。下方记录会自动更新。')
  })
 }
}
boot(async()=>{
 entries()
 if(whoami==='customer')await openCard()
 else if(who!==whoami)login()
 else if(whoami==='owner')owner(await api('stats'))
 else await openCashier()
}).catch(e=>{
 entries()
 const message=e.name==='SecurityError'?'本站存储被禁止。请允许浏览器保存本站数据，或换用普通窗口后重试。':e.message?.includes('连接')||e.message?.includes('服务')?e.message:'打开失败，请允许本站使用浏览器存储并重试。'
 $('#main').innerHTML='<section class="box stack narrow"><h2>暂时无法打开</h2><p>'+E(message)+'</p><button id="retry">重新连接</button></section>'
 $('#retry').onclick=()=>location.reload()
})
