'use strict'
function dialogView(head,body){
 const box=$('#modal')
 box.innerHTML=`<div class="stack"><div class="spread"><h2 id="modalHeading">${head}</h2><button class="ghost tiny" id="dismiss">关闭</button></div>${body}</div>`
 $('#dismiss').onclick=()=>box.close()
 box.onclose=()=>{box.replaceChildren();sync()}
 box.showModal()
 return box
}
function saveDevice(seed){
 try{
  localStorage.setItem(guestKey,seed)
  sessionStorage.setItem(sKey,seed)
 }catch{throw Error('浏览器禁止保存本站数据，请允许本地存储或换用普通浏览窗口后重试。')}
}
function backupCard(m){
 const box=dialogView('会员卡备份',`<p>会员号 ${E(m.mid)}。换设备时需同时输入会员号和一次性找回码。请分开保管，勿向店员出示。</p>
 <small>${m.backup?'重新生成会立即作废先前的找回码。':'没有找回码且原设备丢失时，无法仅凭会员号找回。'}</small>
 <button id="createBackup">${m.backup?'作废旧码并重新生成':'生成一次性找回码'}</button><div id="backupResult" hidden></div>`)
 click('#createBackup',async()=>{
  const key=uid()
  await api('backup',{key})
  if(!box.open)return
  $('#createBackup').hidden=true
  $('#backupResult').hidden=false
  $('#backupResult').innerHTML=`<label>一次性找回码<input id="privateKey" readonly type="password" autocomplete="off" value="${key}"></label><div class="row"><button class="ghost tiny" id="reveal">显示</button><button id="copyKey" class="tiny">复制找回码</button></div><p id="copied" role="status">关闭后无法再次查看，请先安全保存。</p>`
  $('#reveal').onclick=()=>{const show=$('#privateKey').type==='password';$('#privateKey').type=show?'text':'password';$('#reveal').textContent=show?'隐藏':'显示'}
  click('#copyKey',async()=>{try{await navigator.clipboard.writeText(key);$('#copied').textContent='已复制，请存入安全位置并清空剪贴板。'}catch{$('#copied').textContent='浏览器不允许复制，请点显示后自行保存。'}})
 })
}
function recovery(){
 const box=dialogView('找回会员卡',`<small>在原设备的「会员卡备份」生成找回码。找回成功后，原设备和该码同时失效。</small>
 ${field('recoverMid','会员号','','text','placeholder="卡面 M 开头的 9 位编号" autocomplete="off"')}
 ${field('recoverKey','一次性找回码','','password','placeholder="32 位找回码" autocomplete="off"')}
 <button id="restore">找回并移至本设备</button>`)
 click('#restore',async()=>{
  const mid=take('recoverMid'),key=take('recoverKey').toLowerCase()
  const err={}
  if(!/^M[A-Za-z0-9_-]{8}$/.test(mid))err.recoverMid='请填写 M 开头的 9 位会员号，注意大小写'
  if(!/^[0-9a-f]{32}$/.test(key))err.recoverKey='请填写 32 位找回码，仅含 0–9 和 a–f'
  if(issues(err))return
  const seed=uid()+uid()
  saveDevice(seed)
  try{
   const m=await api('recover',{mid,key})
   box.close();customer(m);window.scrollTo(0,0);say('已找回原卡。请重新备份找回码。')
  }catch(e){
   if(e.status){$('#recoverKey').value='';if(!issues(e.fields||{}))issues({recoverKey:e.message})}
   else {
    try{
     const m=await api('card')
     if(m.mid!==mid)throw Error()
     box.close();customer(m);say('已核对找回结果。请重新备份。')
    }catch{
     $('#recoverKey').value=''
     $('#restore').hidden=true
     problem($('#restore'),'连接中断，请先刷新查看是否已找回。若未恢复，再输入原码重试。')
     const retry=document.createElement('button')
     retry.textContent='刷新核对结果';retry.onclick=()=>location.reload()
     box.querySelector('.stack').append(retry)
    }
   }
  }
 })
}
async function join(){
 let seed=localStorage.getItem(guestKey)
 if(!/^[a-f0-9]{64}$/.test(seed||'')||seed!==token())seed=uid()+uid()
 saveDevice(seed)
 const opt=all('.opt input:checked').map(c=>c.value)
 try{
  const m=await api('join',{opt})
  customer(m);window.scrollTo(0,0);say('会员卡已就绪，请先备份找回码。')
 }catch(e){problem($('#join'),e.status?e.message:'未能确认领卡结果，请检查连接后用原选择重试，不会重复领卡。')}
}
async function openCard(){
 const seed=localStorage.getItem(guestKey)
 if(!seed)return welcome()
 sessionStorage.setItem(sKey,seed)
 try{customer(await api('card'))}catch(e){
  if(e.status!==403)throw e
  sessionStorage.removeItem(sKey)
  welcome();say('本机卡已失效，请使用最新找回码恢复。',true)
 }
}
window.addEventListener('storage',e=>{if(whoami==='customer'&&(!e.key||e.key===guestKey))location.reload()})
