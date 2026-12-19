'use strict'
// Slippy tiles in Web Mercator. Only the published destination can leave the page.
// Device coordinates are used solely inside the distance callback.
const deg=Math.PI/180
function project(lat,lon,z){
 const scale=256*2**z
 return [scale*(lon+180)/360,scale*(1-Math.asinh(Math.tan(lat*deg))/Math.PI)/2]
}
function unproject(x,y,z){
 const scale=256*2**z
 return [Math.atan(Math.sinh(Math.PI*(1-2*Math.max(0,Math.min(1,y/scale)))))/deg,
  ((x/scale*360%360)+360)%360-180]
}
function distanceMeters(a,b){
 const h=Math.sin((b.lat-a.latitude)*deg/2)**2+Math.cos(a.latitude*deg)*Math.cos(b.lat*deg)*Math.sin((b.lon-a.longitude)*deg/2)**2
 return 12742000*Math.asin(Math.sqrt(Math.min(1,h)))
}
function locate(shop){
 const out=$('#distance')
 const fallback='可按公开地址找店或自行打开导航。'
 if(!window.isSecureContext){out.textContent='当前连接不安全，浏览器无法定位。请改用 HTTPS 或本机回环地址。'+fallback;return}
 if(!navigator.onLine){out.textContent='网络已断开，请联网重试。也可先记下公开地址。';return}
 if(!navigator.geolocation){out.textContent='浏览器不提供定位。'+fallback;return}
 out.textContent='正在向浏览器请求一次定位…'
 navigator.geolocation.getCurrentPosition(pos=>{
  const metres=distanceMeters(pos.coords,shop)
  out.textContent='距门店直线约 '+(metres<1000?Math.round(metres)+' 米':(metres/1000).toFixed(1)+' 公里')+'，设备定位精度约 '+Math.ceil(pos.coords.accuracy)+' 米。实际路程以导航为准。'
 },e=>{out.textContent=({1:'定位被拒绝，请在浏览器站点权限中允许定位后重试。',2:'设备暂时无法确定位置，请稍后重试。',3:'定位超时，请重试。'}[e.code]||'定位不可用。')+fallback},{timeout:9000,maximumAge:0,enableHighAccuracy:false})
}
function coords(errors){
 const data={}
 for(const [name,max] of [['lat',85.051128],['lon',180]]){
  const val=take(name)
  if(!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(val)||Math.abs(+val)>max)errors[name]='请填 −'+max+' 至 '+max+' 的十进制度数'
  else data[name]=+val
 }
 return data
}
function mapControl(shop,edit){
 const map=$('#tiles'),note=$('#mapInfo')
 let z=shop.address?17:2,center=shop.address?[shop.lat,shop.lon]:[0,0],loaded=false
 let selected=shop.address?center:null,tilesReady=false
 const redraw=()=>{
  if(!loaded)return
  const n=2**z,w=map.clientWidth,h=map.clientHeight
  const [x,y]=project(...center,z),left=x-w/2,top=y-h/2
  map.replaceChildren()
  tilesReady=false
  let failed=false
  note.textContent='正在加载地图…'
  for(let a=Math.floor(left/256);a<Math.ceil((left+w)/256);a++)
   for(let b=Math.max(0,Math.floor(top/256));b<Math.min(n,Math.ceil((top+h)/256));b++){
    const tile=new Image(256,256)
    tile.alt='';tile.draggable=false;tile.referrerPolicy='origin'
    tile.style.cssText=`position:absolute;left:${a*256-left}px;top:${b*256-top}px;max-width:none;pointer-events:none`
    tile.onload=()=>{if(tile.isConnected&&!failed){tilesReady=true;note.textContent='缩放 '+z+' 级。方向键平移，+ / − 缩放。'+(edit?'点击地图或按回车选择中心。':'')}}
    tile.onerror=()=>{if(tile.isConnected){failed=true;tilesReady=false;note.textContent='地图未加载，请检查网络后重试。'+(edit?'也可手动填写已核实的营业坐标。':'可按上方地址找店。')}}
    tile.src=`https://tile.openstreetmap.org/${z}/${(a%n+n)%n}/${b}.png`
    map.append(tile)
   }
  if(selected){
   const [mx,my]=project(...selected,z),pin=document.createElement('span')
   pin.className='pin';pin.style.left=mx-left+'px';pin.style.top=my-top+'px';map.append(pin)
  }
 }
 const zoom=d=>{z=Math.max(1,Math.min(19,z+d));redraw()}
 const move=(dx,dy)=>{
  const [x,y]=project(...center,z)
  center=unproject(x+dx,y+dy,z);redraw()
 }
 function pick(dx,dy){
  if(!edit||!tilesReady)return
  const [x,y]=project(...center,z)
  selected=unproject(x+dx,y+dy,z)
  selected[0]=Math.max(-85.051128,Math.min(85.051128,selected[0]))
  $('#lat').value=selected[0].toFixed(6);$('#lon').value=selected[1].toFixed(6)
  for(const k of ['lat','lon'])clearIssue($('#'+k))
  $('#confirmed').checked=false
  center=selected;redraw()
 }
 $('#loadMap').onclick=()=>{
  if(!navigator.onLine){note.textContent='网络已断开，联网后请重新加载。可先使用地址或坐标。';return}
  if(edit){
   const err={},parsed=coords(err)
   if(!Object.keys(err).length){center=selected=[parsed.lat,parsed.lon];z=17}
   else if(take('lat')||take('lon')){issues(err);return}
  }
  loaded=true;$('#mapPanel').hidden=false;$('#loadMap').textContent='重新加载地图'
  redraw();map.focus()
 }
 $('#plus').onclick=()=>zoom(1);$('#minus').onclick=()=>zoom(-1)
 $('#recenter').onclick=()=>{if(selected){center=selected;z=17;redraw()}}
 map.onkeydown=e=>{
  const keys={ArrowLeft:()=>move(-100,0),ArrowRight:()=>move(100,0),ArrowUp:()=>move(0,-100),ArrowDown:()=>move(0,100),'+':()=>zoom(1),'=':()=>zoom(1),'-':()=>zoom(-1),Enter:()=>pick(0,0)}
  if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
 }
 let start
 map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY]}
 map.onpointercancel=()=>start=null
 map.onpointerup=e=>{
  if(!start)return
  const dx=start[0]-e.clientX,dy=start[1]-e.clientY,r=map.getBoundingClientRect()
  start=null
  if(Math.abs(dx)+Math.abs(dy)>6)move(dx,dy)
  else pick(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)
 }
 if(edit)for(const name of ['lat','lon','address'])$('#'+name).oninput=()=>{
  $('#confirmed').checked=false
  if(name!=='address'){selected=null;map.querySelector('.pin')?.remove();if(loaded)note.textContent='已修改坐标，请重新加载地图核对。'}
 }
 const resize=()=>{if(map.isConnected)redraw()}
 window.addEventListener('resize',resize)
 $('#modal').addEventListener('close',()=>window.removeEventListener('resize',resize),{once:true})
}
async function openMap(edit){
 const shop=await api('location')
 if(!edit&&!shop.address){
  dialogView('查找门店','<p>门店尚未公布营业地址，请向门店确认。领卡、积分和站内通知仍可正常使用。</p>')
  return
 }
 const target=encodeURIComponent(shop.lat+','+shop.lon)
 const box=dialogView(edit?'管理营业点':'陶仙居鱼籽炸酱面',`${edit?`
  <p>只发布已核实的营业地址。手动填入 WGS84 坐标，或加载地图后选点。</p>
  ${field('address','公开营业地址',shop.address,'text','autocomplete="off"')}
  <div class="pair fields">${field('lat','纬度',shop.lat??'','text') }${field('lon','经度',shop.lon??'','text')}</div>`:`
  <div class="light"><b>${E(shop.address)}</b><p>店主确认 · WGS84　${shop.lat}, ${shop.lon}</p></div>
  <small>定位由浏览器提供，仅在本页计算直线距离，不保存或上传设备位置。导航将另开 Google 地图，仅传门店坐标。</small>
  <div class="row"><button id="locate">定位算距离</button><a id="navigate" class="btn ghost" rel="noopener noreferrer" target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=${target}">打开导航 ↗</a></div><p id="distance" role="status"></p>`}
  <small>点击加载后，浏览器将向 OpenStreetMap 请求当前视野的地图图块，服务方可见网络地址和本站来源。</small>
  <button class="ghost" id="loadMap">加载地图${edit?'并选点':''}</button>
  <div id="mapPanel" hidden>
   <div id="tiles" tabindex="0" role="application" aria-label="营业点地图，方向键平移，加减键缩放"></div>
   <div class="spread"><button id="minus" aria-label="缩小">−</button><button id="recenter" class="ghost tiny">回到选点</button><button id="plus" aria-label="放大">+</button></div>
   <small>© <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer" target="_blank">OpenStreetMap 贡献者</a></small>
  </div><small id="mapInfo" role="status"></small>
  ${edit?`<label class="opt"><input type="checkbox" id="confirmed">我已核对营业点，同意公开此地址与坐标</label><button id="publish">保存并公开</button>${shop.address?'<button class="ghost" id="unpublish">撤下营业点</button>':''}`:''}`)
 mapControl(shop,edit)
 if(!edit){$('#locate').onclick=()=>locate(shop);return}
 click('#publish',async()=>{
  const errors={},address=take('address')
  if([...address].length<2||[...address].length>100)errors.address='请填写 2 至 100 个字的公开营业地址'
  const pos=coords(errors),confirmed=$('#confirmed').checked
  if(!confirmed)errors.confirmed='请核对地址和坐标并确认公开'
  if(issues(errors))return
  await api('publish',{address,...pos,confirmed,revision:shop.revision})
  box.close();say('营业点已更新。顾客可从会员卡或到店提醒查找。')
 })
 click('#unpublish',async()=>{
  await api('publish',{clear:true,revision:shop.revision})
  box.close();say('已撤下营业点。')
 })
}
