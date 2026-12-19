'use strict'
function draft(){
 if(!$('#mid'))return {}
 return {mid:take('mid'),oid:take('oid'),gross:take('gross'),used:take('used'),coupon:$('#ticket')?.checked?take('ticket'):''}
}
const pendingKey='pending-order-21'
async function openCashier(){
 const pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null')
 if(pending){
  try{return sales(await api('sales',{mid:pending.mid,oid:pending.oid}))}
  catch(e){if(e.status!==404)throw e}
  return sales(await api('sales',{mid:pending.mid}))
 }
 sales(await api('sales'))
}
function sales(v,d={}){
 const scope=v.orders.length?{oid:v.orders[0].oid}:v.people.length?{mid:v.people[0].mid}:{}
 const lookupMid=$('#lookupMid')?.value||''
 const uncertain=JSON.parse(sessionStorage.getItem(pendingKey)||'null')
 if(uncertain&&v.people.some(p=>p.mid===uncertain.mid)){
  const found=v.orders.find(o=>o.oid===uncertain.oid)
  if(found){
   sessionStorage.removeItem(pendingKey)
   if(found.mid===uncertain.mid&&found.paid===Math.round(uncertain.gross*100)-uncertain.used*10-(uncertain.coupon?500:0)
      &&found.gross===Math.round(uncertain.gross*100)&&found.used===+uncertain.used&&found.coupon===uncertain.coupon){
    v.order=found;v.replay=true;d={}
   }else say('单号已有其他消费，请先查单核对。',true)
  }else if(!d.mid){d=uncertain;say('已恢复未确认订单，请核对后按原单号重试。',true)}
 }
 const result=v.order
 const refund=v.orders.find(o=>o.oid===v.refunded)
 const current=result?.mid||d.mid
 const query=$('#lookup')?.value||''
 const completed=result?`<section class="box receipt" role="status"><div class="spread"><b>${result.refund?'原单已全退':v.replay?'已按原单回读':'记账完成'} · ${E(result.oid)}</b><b>${E(result.mid)}</b></div><h2>原单实付 ${yuan(result.paid)}</h2><p>抵扣 ${result.used} 分 · ${result.coupon?'生日券减 5 元':'未使用生日券'} · 新增 ${result.earned} 分</p><small>请顾客在会员卡上核对最近消费。</small></section>`:
 refund?`<section class="box receipt" role="status"><h2>${v.replay?'已退过，未重复处理':'全退完成'} · ${E(refund.oid)}　${yuan(refund.paid)}</h2><p>${E(refund.mid)} · ${E(refund.reason)} · 当时积分 ${refund.before} → ${refund.after}。修正错账请核对会员后使用新单号。</p></section>`:''
 $('#main').innerHTML=`<div class="stack"><div class="spread"><h1>到店记账</h1><div class="row"><button id="refresh" class="ghost tiny">刷新当前记录</button><button id="clearCard" class="ghost tiny">结束本单</button></div></div>
 <section class="box pair lookup"><div class="bar">${field('lookupMid','新消费 · 完整会员号',lookupMid,'text','placeholder="请顾客出示卡号" autocomplete="off"')}<button id="findMember">核对会员</button></div>
 <div class="bar">${field('lookup','退款 · 完整消费单号',query,'text','placeholder="按原收据查单" autocomplete="off"')}<button class="ghost" id="findBill">查原单</button></div></section>
 ${completed}<div class="cols register"><section class="box stack"><h2>登记新消费</h2><small>只记录已收款消费，不处理资金。请核对下方会员号。</small>
 ${v.people.length?`<div class="pair fields">${choose(v.people,current,'会员号')}${field('oid','消费单号',d.oid??'T'+uid().slice(0,9).toUpperCase(),'text','maxlength="35"')}</div>
 <div class="pair fields">${field('gross','原价（元）',d.gross??'','number','min="0.01" step="0.01" placeholder="输入原价"')}${field('used','抵扣积分',d.used??'0','number','min="0" step="10"')}</div>
 <div class="light" id="member"></div><output id="estimate" class="estimate" aria-live="polite"></output><button id="order">确认消费并核销所选权益</button>`:'<p>请先输入卡面会员号，点「核对会员」查看可用权益。</p>'}</section>
 <section class="box stack"><h2>积分与纠错</h2><small>复核实退金额和积分后方可全退。已抵积分退回，新增积分冲回，余额可能为负。原券不返。</small>
 <div class="light">每满 1 元积 1 分，10 分抵 1 元。原价满 20 元可用生日券减 5 元。抵扣后须有实付。</div></section></div>
 <section class="box stack" id="bills"><h2>本次查询的订单</h2>
 ${table(['单号 / 时间','会员','原价','抵扣','生日券','实付','新增','操作 / 原因'],v.orders.map((o,i)=>[E(o.oid)+'<br><small>'+time(o.registered)+'</small>',E(o.mid),yuan(o.gross),o.used+' 分',o.coupon?'已核销':'—',yuan(o.paid),o.earned+' 分',o.refund?`<b>已全退</b><br><small>${E(o.reason||'历史退款')} · ${time(o.refund)}</small>`:`<button id="refund${i}" class="ghost">复核退款</button>`]))}</section>
 <dialog id="review"></dialog></div>`
 const reset=()=>{sessionStorage.removeItem(pendingKey);$('#lookupMid').value='';$('#lookup').value='';sales({people:[],orders:[]});$('#lookupMid').focus()}
 $('#clearCard').onclick=reset
 click('#findMember',async()=>{
  const mid=take('lookupMid')
  if(!/^M[A-Za-z0-9_-]{8}$/.test(mid))return issues({lookupMid:'请输入 M 开头的完整 9 位会员号，区分大小写'})
  const next=await api('sales',{mid})
  $('#lookup').value=''
  sales(next);$('#gross').focus()
 })
 click('#findBill',async()=>{
  const oid=take('lookup')
  if(!/^[A-Za-z0-9_-]{1,35}$/.test(oid))return issues({lookup:'按收据输入 1 至 35 位单号，限字母、数字、短横线和下划线'})
  const next=await api('sales',{oid})
  $('#lookupMid').value=''
  sales(next);$('#bills').scrollIntoView({block:'center'})
 })
 for(const [key,btn] of [['lookup','findBill'],['lookupMid','findMember']]){
  $('#'+key).onkeydown=e=>{if(e.key==='Enter')$('#'+btn).click()}
  $('#'+key).oninput=()=>{
   if(!v.people.length)return
   $('#order').disabled=true
   $('.register').hidden=true;$('#bills').hidden=true
   if($('.receipt'))$('.receipt').hidden=true
   live=null
  }
 }
 click('#refresh',async()=>sales(await api('sales',scope),draft()))
 if(v.people.length)watch('sales',scope,v,next=>sales(next,draft()))
 else live=null
 if(v.people.length){
  const person=()=>v.people.find(m=>m.mid===take('mid'))
  const redraw=()=>{
   const m=person()
   $('#member').innerHTML=`<div class="spread"><b>余额 ${m.balance} 分</b><button class="ghost tiny" id="useMax">抵扣可用积分</button></div>${m.ticket?`<label class="opt"><input type="checkbox" id="ticket" value="${E(m.ticket)}"> 使用生日券 · 满 20 减 5</label>`:'无可用生日券'}`
   $('#useMax').onclick=()=>{$('#used').value=maximum();recalc()}
  }
  const maximum=()=>{
   const price=Math.round(+take('gross')*100)-($('#ticket')?.checked?500:0)
   return Math.max(0,Math.min(99999,Math.floor(person().balance/10),Math.floor((price-1)/100)))*10
  }
  const recalc=()=>{
   const used=+take('used'),price=Math.round(+take('gross')*100),ticket=$('#ticket')?.checked
   const balance=person().balance,paid=price-used*10-(ticket?500:0)
   const errors={}
   if(!/^[A-Za-z0-9_-]{1,35}$/.test(take('oid')))errors.oid='请输入 1 至 35 位字母、数字、下划线或短横线'
   if(!/^\d+(\.\d{1,2})?$/.test(take('gross'))||price<=0||price>9999999)errors.gross='请填 0.01 至 99999.99 元，最多两位小数'
   else if(ticket&&price<2000)errors.gross='生日券满 20 元可用，请核对原价或取消勾选'
   if(!/^\d+$/.test(take('used'))||used%10||used>Math.min(999990,Math.max(balance,0)))errors.used='请按余额填整十分，不抵扣请填 0'
   else if(!errors.gross&&paid<=0)errors.used='请减少抵扣，实付须大于零'
   const err=Object.values(errors)[0]
   if(!errors.gross)clearIssue($('#gross'))
   if(!errors.used)clearIssue($('#used'))
   if(!ticket)clearIssue($('#ticket'))
   $('#useMax').disabled=!(maximum()>0)
   $('#useMax').textContent='抵扣 '+maximum()+' 分'
   $('#estimate').innerHTML=(err?E(err):'')||'<small>原价 '+yuan(price)+' − 积分 '+yuan(used*10)+' − 生日券 '+yuan(ticket?500:0)+'</small><div class="spread"><b>预计实付 '+yuan(paid)+'</b><b>新增 '+Math.floor(paid/100)+' 分</b></div><small>预计结余 '+(balance-used+Math.floor(paid/100))+' 分</small>'
   $('#estimate').classList.toggle('danger',!!err&&!!take('gross'))
   return errors
  }
  $('#mid').onchange=()=>{redraw();$('#used').value='0';recalc()};redraw()
  if(d.coupon){
   if(person().ticket===d.coupon)$('#ticket').checked=true
   else {issues({gross:'原券已不可用，请重新核对实付后再记账。'})}
  }
  $('#member').onchange=$('#gross').oninput=$('#used').oninput=$('#oid').oninput=recalc;recalc()
  click('#order',async()=>{
   if(issues(recalc()))return
   const data=draft()
   sessionStorage.setItem(pendingKey,JSON.stringify(data))
   try{
    const next=await api('order',{...data,gross:Math.round(+data.gross*100),used:+data.used})
    sessionStorage.removeItem(pendingKey)
    sales(next)
   }catch(e){if(e.status)sessionStorage.removeItem(pendingKey);throw e}
   window.scrollTo(0,0)
  })
 }
 v.orders.forEach((o,i)=>click('#refund'+i,async()=>{
  const before=v.people.find(m=>m.mid===o.mid).balance
  const after=before+o.used-o.earned,dialog=$('#review')
  dialog.innerHTML=`<div class="stack"><h2>复核全额退款</h2>
   <div><b>${E(o.oid)}　/　${E(o.mid)}</b><p>${time(o.registered)} · 原价 ${yuan(o.gross)} · 积分抵 ${yuan(o.used*10)} · 券抵 ${yuan(o.coupon?500:0)}</p></div>
   <div class="light"><h2>应退金额 ${yuan(o.paid)}</h2><p>返还 ${o.used} 分，冲回 ${o.earned} 分</p><b>积分余额 ${before} → ${after}</b></div>
   <small class="danger">${after<0?'退款后余额为负。':''}${o.coupon?'已核销生日券不返。':''}仅登记已完成的全退，不划款。确认后不能撤销，待发提醒会取消。</small>
   <label>退款原因<select id="reason"><option value="">请选择退款原因</option><option>错记会员</option><option>金额有误</option><option>重复记账</option><option>取消消费</option></select></label>
   <div id="refundError" role="alert" hidden class="danger"></div>
   <div class="spread"><button id="back" class="ghost">返回核对</button><button id="confirmRefund" disabled>确认全退 ${yuan(o.paid)}</button></div></div>`
  dialog.showModal()
  $('#reason').onchange=()=>{$('#confirmRefund').disabled=!take('reason');$('#refundError').hidden=true}
  $('#back').onclick=()=>dialog.close()
  click('#confirmRefund',async()=>{
   try{
    const next=await api('refund',{mid:o.mid,oid:o.oid,paid:o.paid,balance:before,reason:take('reason')})
    dialog.close();sales(next,draft());window.scrollTo(0,0)
   }catch(e){$('#refundError').hidden=false;$('#refundError').textContent=e.message+' 可返回核对，刷新会员和订单。'}
  })
 }))
}
