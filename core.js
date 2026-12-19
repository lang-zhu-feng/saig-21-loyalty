const $=q=>document.querySelector(q),all=q=>Array.from(document.querySelectorAll(q)),E=x=>String(x??'').replace(/[&<>"']/g,i=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[i])),yuan=v=>'¥'+(Number(v)/100).toFixed(2),uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16))).map(x=>x.toString(16).padStart(2,'0')).join('');
let activeActions=0;let who='guest',tt;const area=new URLSearchParams(location.search).get('view')||'home',sKey='s'+location.port+area;
const token=()=>sessionStorage.getItem(sKey)||'';
async function api(task,data={}){
 let res;try{res=await fetch('/api/'+task,{method:'POST',headers:{'Content-Type':'application/json','X-Session':token()},body:JSON.stringify(data),signal:AbortSignal.timeout(10000)})}catch{throw Error('连接中断，结果未确认。请恢复连接后刷新，记账重试请保留原单号。')}
 let a;try{a=await res.json()}catch{throw Error('服务未正常响应，请稍后刷新核对。')}
 if(!res.ok)throw Object.assign(Error(a.error||'操作未成功，请稍后重试'),{status:res.status,fields:a.fields})
 return a
}
function say(s,error=false){let b=$('#toast');b.textContent=s;b.hidden=false;b.className=error?'bad':'';clearTimeout(tt);tt=setTimeout(()=>b.hidden=true,4500)}
function click(sel,fn){const b=$(sel);if(!b)return;b.onclick=async e=>{e.preventDefault();clearIssue(b);b.disabled=true;activeActions++;try{await fn(e)}catch(ex){if(!issues(ex.fields||{}))problem(b,ex.name==='Error'?ex.message:'操作未完成，请检查本站存储权限并重试。')}finally{activeActions--;b.disabled=false}}}
function field(id,label,value='',type='text',attrs=''){return '<label>'+E(label)+'<input id="'+id+'" type="'+type+'" value="'+E(value)+'" '+attrs+'></label>'}
function take(id){return $('#'+id).value.trim()}
function table(head,body){if(!body.length)return '<p class="muted">暂无记录</p>';return '<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map((v,i)=>'<td data-label="'+E(head[i])+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function issues(errors,focus=true){
 let first
 for(const [id,msg] of Object.entries(errors)){
  const input=document.getElementById(id)
  if(!input)continue
  const err=document.createElement('small')
  clearIssue(input)
  err.id='err-'+id;err.className='issue';err.setAttribute('role','alert');err.textContent=msg
  input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',err.id)
  input.insertAdjacentElement('afterend',err)
  first??=input
 }
 if(first&&focus){first.focus({preventScroll:true});first.scrollIntoView({block:'center'})}
 return !!first
}
function clearIssue(node){
 if(!node?.id)return
 document.getElementById('err-'+node.id)?.remove()
 node.removeAttribute('aria-invalid');node.removeAttribute('aria-describedby')
}
document.addEventListener('input',e=>clearIssue(e.target))
function problem(node,msg){
 const text=msg||'操作失败，请重试'
 if(node?.id)issues({[node.id]:text},false)
 say(text,true)
}
function login(){
 $('#main').innerHTML=`<section class="box stack narrow"><small>门店工作台</small><h2>${title[area]}登录</h2><p>请使用管理员单独发放的本岗位凭据。</p>${field('code','工作凭据','','password','autocomplete="off"')}<button id="signin">登录</button></section>`
 $('#code').onkeydown=e=>{if(e.key==='Enter')$('#signin').click()}
 click('#signin',async()=>{
  if(!take('code'))return issues({code:'请输入本岗位工作凭据'})
  try{await enter(take('code'));location.reload()}catch(e){$('#code').value='';issues({code:e.name==='Error'?e.message:'请允许本站使用浏览器会话存储后重试。'})}
 })
}
async function enter(code){const a=await api('login',{code,area});if(a.role!==area){throw Error('凭据与当前岗位不匹配，请核对后重试')}sessionStorage.setItem(sKey,a.token);who=a.role}
async function boot(start){
 if(location.hash)history.replaceState(null,'',location.pathname+location.search)
 const session=await api('me')
 if(session.revision!==9)throw Error('当前为旧版服务，请在本次使用结束后关闭本题旧窗口，重新双击启动。')
 who=session.role
 if(who!=='guest'){$('#logout').hidden=false;click('#logout',async()=>{await api('logout');sessionStorage.removeItem(sKey);sessionStorage.removeItem('pending-order-21');location.reload()})}
 await start()
}
window.addEventListener('unhandledrejection',()=>say('操作未完成，请刷新后重试。',true))
