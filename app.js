import {initConsole} from './console.js?v=3eb7bfd17b'
import {drawFrequency} from './frequency.js?v=3eb7bfd17b'
import {addShield,sampleShield} from './shield-rig.js?v=3eb7bfd17b'
import {icon,setupIcons} from './icons.js?v=3eb7bfd17b'
import {fmt,stream,spark,empty} from './plots.js?v=3eb7bfd17b'
import {createReview} from './review.js?v=3eb7bfd17b'

const $=id=>document.getElementById(id)
const all=selector=>document.querySelectorAll(selector)
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
const pad=n=>String(n).padStart(2,'0')
const clock=t=>`${pad(Math.floor(t/60))}:${pad(Math.floor(t)%60)}.${Math.floor(t*10+1e-6)%10}`
const kp=s=>`K${Math.floor(s/1000)}+${fmt(s%1000,1).padStart(5,'0')}`
const split=(k,v)=>`<div class="dataSplit"><span>${k}</span><b>${v}</b></div>`
let phases
const url=new URLSearchParams(location.search)
const driving=document.documentElement.dataset.scenario==='drive'
const when=e=>e.driveTime??e.t
const sourceOf=e=>e?.drive??e?.wall
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
const compact=matchMedia('(max-width: 900px), (max-height: 530px), (max-width:1080px) and (pointer:coarse), (orientation:portrait) and (max-width:1200px)')
function updateLayout(){
  const dial=document.querySelector('#operations button[data-device="TBM-01"]')
  if(dial)dial.id=compact.matches?'dialLink':'shieldEntry'
  document.body.classList.toggle('wide',!compact.matches)
  document.body.classList.toggle('compact',compact.matches)
}
updateLayout()
let desk
const state={
  time:0,playing:!reduce&&url.get('pause')!=='1',speed:1,
  tour:!reduce, cutaway:false, headlamp:true, selected:null,
  mode:'tour', labels:true, clean:false, guided:!reduce, sound:false, drawer:'',
  station:'MS-07',event:null,sample:null, eventLock:false, shieldView:'face',
}
const shieldID='TBM-01'
const sensors={
  'CH4-01':'甲烷探头','WIND-01':'风速传感器','DUST-01':'粉尘传感器','ROOF-01':'顶板离层仪',
}
const meters={
  rpm:['刀盘转速','r/min',2], torque:['刀盘扭矩','kN·m',0], thrust:['总推力','kN',0],
  advanceRate:['推进速率','mm/min',1], shaftPower:['刀盘功率','kW',1],
  turns:['累计转数','转',3], advanceMm:['累计推进','mm',2],
  ch4:['甲烷','%',2,'CH4-01'],wind:['风速','m/s',2,'WIND-01'],
  dust:['粉尘','mg/m³',1,'DUST-01'],temp:['温度','°C',1],
  separation:['顶板离层','mm',2,'ROOF-01'],
  humidity:['湿度','%RH',1],co:['一氧化碳','ppm',1],stress:['围岩应力','MPa',2]
}
const overview=['ch4','wind','dust','temp','separation']
let world,config,events,samples,review,setAudio,noticeTimer,step=-1,shownCount=-1,mileage=0
let lastTick=0,lastFrame=0,ready=false,streamRecord=null,streamPending=null,streamRetry=0
const chartSpan=1
setupIcons()
$('retry').onclick=()=>location.reload()

import {api} from './remote.js?v=3eb7bfd17b'
function notice(message){
  clearTimeout(noticeTimer)
  $('notice').textContent=message; $('notice').hidden=false
  noticeTimer=setTimeout(()=>$('notice').hidden=true,2600)
}
function iconButton(id,k,title){
  const el=$(id)
  el.innerHTML=icon(k); el.title=title; el.setAttribute('aria-label',title)
}
function pressed(el,on){
  el.classList.toggle('active',on); el.setAttribute('aria-pressed',String(on))
}
function toolTray(show){
  document.body.classList.toggle('toolsOpen',show)
  $('openTools').setAttribute('aria-expanded',String(show))
}
function panelChip(){
  const chip=state.cutaway||state.selected==='wall'?state.event?.id:state.selected
  $('panelChip').textContent=chip===shieldID?'盾构机 '+fmt(state.sample?.rpm,2)+' r/min':chip?chip+' 详情':'台阵监测'
}
function updateMotion(){
  let label=state.cutaway?'震源剖视':state.selected?'设备特写':state.tour?'自动巡游':'自由漫游'
  if(!state.cutaway){
    if(state.selected==='wall'||(state.tour&&((state.time>=(driving?37.8:38.6)&&state.time<42.1)||(state.time>=52&&state.time<54.2))))label=driving?'刀盘震源':'壁面震源'
    else if(state.selected===shieldID)label=state.shieldView==='rear'?'盾尾平台':'刀盘观察位'
    else if(state.tour&&state.time>=53&&state.time<65)label=state.time<57.5?'盾尾平台':'刀盘观察位'
  }
  if($('motion').textContent!==label)$('motion').textContent=label
}
function syncShield(){
  document.body.classList.toggle('shieldFocus',state.selected===shieldID)
  all('[data-shield-view]').forEach(b=>pressed(b,b.dataset.shieldView===state.shieldView))
  updateMotion()
}
function syncButtons(){
  iconButton('play',state.playing?'pause':'play',state.playing?'暂停  空格':'播放  空格')
  syncShield()
  $('waveLegend').hidden=!state.cutaway||!sourceOf(state.event)
  $('wallQuick').hidden=!state.cutaway||!sourceOf(state.event)||!world?.hasWall
  $('trackDrive').hidden=!driving||!world?.hasWall||state.cutaway||!!state.selected
  $('backSection').hidden=state.selected!=='wall'
  document.body.classList.toggle('wallFocus',state.selected==='wall')
  panelChip()
  document.body.classList.toggle('sectionView',state.cutaway)
  $('mileage').textContent=state.cutaway?'局部坐标 · m':kp(mileage)
  pressed($('tour'),state.tour&&!state.cutaway)
  pressed($('lamp'),state.headlamp)
  pressed($('devices'),state.drawer==='devices')
  pressed($('help'),state.drawer==='help')
  $('tour').setAttribute('aria-label',state.tour&&!state.cutaway?'结束自动巡游':'开启自动巡游')
  $('tour').dataset.caption=state.tour&&!state.cutaway?'自由漫游':'自动巡游'
  all('[data-mode]').forEach(el=>pressed(el,state.mode===el.dataset.mode))
  document.body.classList.toggle('lab',state.mode==='analysis')
  document.body.classList.toggle('clean',state.clean)
  $('restore').hidden=!state.clean
  $('analysis').hidden=state.mode!=='analysis'
}
function byTime(t){return events.findLast(e=>when(e)<=t)}
function defaultEvent(){return state.event||byTime(state.time)||events[1]||events[0]}
function currentSample(){return samples[clamp(Math.floor(state.time*10+1e-5),0,samples.length-1)]}
function closeDrawer(){
  state.drawer='';$('drawer').hidden=true
  toolTray(false)
  syncButtons()
}
// During a guided visit follow the instrument on camera. Manual channel choices
// last until the next camera stop and never interrupt a waveform review.
function tourReceiver(t){
  return t<30?'MS-07':t<47?'MS-09':'MS-11'
}
function stationChange(id){
  state.station=id; $('station').value=id
  streamRecord=null;step=-1
}
function showPanel(show){
  if(show&&compact.matches)closeDrawer()
  if(show&&document.body.classList.contains('spacious')){
    document.body.classList.remove('spacious')
    pressed($('spaceMode'),false)
    $('spaceMode').title='收起两侧面板'
    $('spaceMode').setAttribute('aria-label',$('spaceMode').title)
  }
  $('panel').classList.toggle('show',show)
  $('panel').hidden=!show; $('unfold').hidden=show
  $('unfold').classList.toggle('mobile',!show)
  if(show)buildPanel()
}
function manual(){
  if(state.mode==='analysis')return
  state.guided=false
  if(!state.tour&&!state.selected)return
  state.tour=false
  if(state.selected) {state.selected=null; buildPanel()}
  syncButtons()
}
function mode(name,automatic=false){
  world.resetZoom()
  if(state.sound&&name!==state.mode)setAudio(name!=='analysis')
  if(!automatic){state.guided=false; state.eventLock=name!=='tour'}
  if(state.selected)world.stopFocus()
  state.selected=null
  if(name!=='tour'){
    const event=defaultEvent()
    if(!event){notice('记录中暂无微震事件');return}
    state.event=event
    if(!automatic&&when(event)>state.time){state.time=event.t+.12;state.playing=false}
    if(name==='analysis'&&!automatic)state.playing=false
  } else {state.eventLock=false;state.event=byTime(state.time)||null}
  state.cutaway=name!=='tour'
  state.mode=name; state.clean=false
  closeDrawer()
  if(name==='analysis'){
    $('analysis').scrollTop=0
    review.open(state.event,state.station)
  }
  else if(compact.matches)showPanel(false)
  else if(name==='cutaway')showPanel(true)
  else buildPanel()
  step=-1
}
function choose(id,view='analysis'){
  const e=events.find(v=>v.id===id)
  if(!e)return
  state.time=Math.min(e.t+.12,config.duration)
  state.event=e; state.playing=false
  mode(view)
}
function inspectSource(event=state.event){
  if(!sourceOf(event)||!world.hasWall){notice('震源特写需要三维场景');return}
  const t=event.driveTime??(event.t+.12)
  if(state.cutaway||state.selected)mode('tour')
  state.time=t;state.event=event;state.eventLock=true
  state.sample=sampleShield(samples,t)
  state.playing=false;state.tour=false;state.guided=false;state.selected='wall'
  world.focus('wall',sourceOf(event))
  closeDrawer();showPanel(!compact.matches);step=-1
}
function trackDrive(event){
  inspectSource(event)
  state.playing=true;state.eventLock=false;syncButtons()
}
function focus(id){
  state.guided=false;state.tour=false
  if(state.cutaway)mode('tour')
  state.selected=id; step=-1
  if(id===shieldID)state.shieldView='face'
  if(id.startsWith('MS-'))stationChange(id)
  world.focus(id)
  closeDrawer(); showPanel(!compact.matches)
}
function stopFocus(){
  world.stopFocus(); state.selected=null; state.tour=false
  syncButtons(); buildPanel()
  if(compact.matches)showPanel(false)
}
function switchShield(view){
  if(state.selected!==shieldID)return
  state.shieldView=view
  world.focus(shieldID,view)
  syncShield()
  if(compact.matches)showPanel(false)
}
function startTour(){
  if(state.selected)world.stopFocus()
  state.selected=null;state.tour=true;state.guided=true;state.eventLock=false
  mode('tour',true)
  if(state.time>=config.duration)state.time=0
  state.playing=true; syncButtons()
}
function clean(on){
  if(on)state.guided=false
  state.clean=on
  closeDrawer();step=-1
}
function seek(t){
  state.time=clamp(t,0,config.duration);state.eventLock=false;state.guided=false
  state.event=byTime(state.time)||null
  if(state.tour&&!state.cutaway)stationChange(tourReceiver(state.time))
  if(state.selected==='wall'){
    if(state.event)world.focus('wall',sourceOf(state.event))
    else {state.tour=true;mode('tour')}
  }
  if(state.cutaway&&!state.event)mode('tour')
  if(state.time>=config.duration)state.playing=false
  syncButtons();step=-1;buildPanel()
}
function togglePlay(){
  if(state.mode==='analysis')return
  if(state.time>=config.duration)seek(0)
  state.playing=!state.playing;state.eventLock=false; syncButtons()
}
function closeTop(){
  if(state.clean)clean(false)
  else if(state.mode==='analysis')mode('cutaway')
  else if(state.drawer)closeDrawer()
  else if(compact.matches&&!$('panel').hidden)showPanel(false)
  else if(document.body.classList.contains('toolsOpen'))toolTray(false)
  else if(state.selected==='wall')mode('cutaway')
  else if(state.selected)stopFocus()
  else if(state.cutaway)mode('tour')
}
function eventsHTML(){
  return events.map(e=>`<button class="evRow ${state.event?.id===e.id?'active':''}" data-event="${e.id}"><b>${e.id}</b><span>${clock(when(e))}</span><span class="grade ${e.quality==='A'?'':'warn'}">${e.quality}</span>${icon('next')}</button>`).join('')
}
function deviceName(id){
  if(id===shieldID)return '盾构机'
  if(id.startsWith('MS'))return '三分量检波器'
  if(id.startsWith('AC'))return '采集分站'
  return sensors[id]||'监测设备'
}
function toggleDrawer(kind){
  if(state.drawer===kind){closeDrawer();return}
  if(compact.matches){showPanel(false);toolTray(false)}
  let html='', title=''
  state.drawer=kind
  if(kind==='help'){
    title='操作指南'
    const tips=compact.matches?[['转动视角','单指拖动'],['放大或缩小','双指张开、捏合或点 ＋ / −'],['平移画面','放大后双指同向拖动'],['恢复缩放','点右侧倍率'],['设备特写','轻触设备或打开设备索引'],['查看读数','轻触右上角详情'],['切换阶段','展开波形后点选进度条上方标签'],['微调 P 波','每次 − / + 调整 0.25 ms']]:[['转动视角','鼠标拖动'],['移动','W A S D / 方向键 / 滚轮'],['加速','Shift'],['播放或暂停','空格'],['头灯开关','H'],['纯净画面','C'],['退出当前视图','Esc']]
    html=`${tips.map(p=>split(...p)).join('')}
    <p>${driving?'随掘记录以刀盘滚刀破岩为震源。点“跟随刀盘”查看移动的接触点。剖视固定在冲击瞬间，金色为激发点，紫色为独立反演结果。检波器位于刀盘后方，里程方向的定位误差可能较大。':'壁面记录以左右直墙上的固定激发点为震源。点“壁面特写”可查看激发位置。'} 顶部切换震源会载入另一套记录并清空临时改拾。</p>
    <p>点击事件查看剖视。定位偏差为反演位置与激发点的三维距离。在信号分析里可拖动 P 波初至、剔除通道并重新定位。</p>
    <p>本场景使用虚构隧道和合成信号，仅供演示，不用于现场安全判断。</p>`
  } else if(kind==='events'){
    title='事件目录'
    html='<h3>全部记录 · 按时间排列</h3>'+eventsHTML()
  } else {
    title='设备索引'
    const row=id=>`<button class="deviceRow" data-device="${id}"><b>${id}</b><span>${deviceName(id)}</span><i class="online" data-link="${id}"></i></button>`
    html=`<h3>施工设备</h3>${row(shieldID)}<h3>三分量检波器</h3>${config.stations.map(s=>row(s.id)).join('')}<h3>采集分站</h3>${[1,2,3,4].map(i=>row('AC-'+pad(i))).join('')}<h3>环境监测</h3>${Object.keys(sensors).map(row).join('')}`
  }
  $('drawer').innerHTML=`<div class="panelTitle"><h2>${title}</h2><button class="icon mini" id="hideDrawer" aria-label="关闭">${icon('close')}</button></div><div class="drawerBody">${html}</div>`
  $('hideDrawer').onclick=closeDrawer
  $('drawer').hidden=false;syncButtons();step=-1
}
function reading(k){
  const [label,unit,,id]=meters[k],tag=id?'button':'div'
  return `<${tag} class="meter" ${id?`data-device="${id}"`:''}><span>${label}</span><canvas data-series="${k}" aria-hidden="true"></canvas><b data-value="${k}"></b><small>${unit}</small></${tag}>`
}
function panelContent(title,html){
  if(title==='台阵监测'&&!compact.matches)$('panelTitle').innerHTML=icon('array')+title
  else $('panelTitle').textContent=title
  $('panelBody').innerHTML=html
  $('panelBody').scrollTop=0
}
const diagnostics=[
  ['voltage','供电电压','V',2],['clockUs','校时偏差','μs',2],
  ['lossPct','丢包率','%',2],['noise','底噪 RMS','mm/s',4],
  ['health','健康评分','/ 100',1],['channels','在线通道','',0]
]
function hardwareGrid(){
  return '<div class="hardware">'+diagnostics.map(([field,title])=>
    `<div ${field==='noise'?'title="近一秒带通三分量合成底噪"':''}>${title}<b data-diag="${field}">—</b></div>`
  ).join('')+'</div>'
}
const isOffline=(sample,id)=>sample.health?.[id]?.online===false||sample.offline.includes(id)
function updateHardware(sample,id){
  const record=sample.health?.[id]
  const ac=id.startsWith('AC-'), base=(Number(id.slice(-2))-1)*3
  const members=ac?config.stations.slice(base,base+3).map(s=>s.id):[id]
  const count=isOffline(sample,id)?0:members.filter(s=>!isOffline(sample,s)).length*3
  for(const [field,,unit,digits] of diagnostics){
    const el=document.querySelector(`[data-diag="${field}"]`)
    if(!el)continue
    if(field==='channels'){
      el.textContent=count+' / '+members.length*3
      el.classList.toggle('warn',count!==members.length*3)
      continue
    }
    const v=record?.[field]
    el.innerHTML=Number.isFinite(v)?fmt(v,digits)+' <small>'+unit+'</small>':'—'
  }
}
function shieldPanel(){
  const keys=['rpm','torque','thrust','advanceRate','shaftPower','turns','advanceMm']
  panelContent('盾构机工况',`
    <div class="shieldIdentity"><b>TBM-01</b><span>⌀ 4.24 m</span><strong id="shieldState"></strong></div>
    <div class="rigViews" aria-label="盾构机视角">
      <button data-shield-view="face">刀盘正面</button>
      <button data-shield-view="rear">盾尾平台</button>
    </div>
    <div class="shieldMeters">${keys.map(reading).join('')}
      <div class="detailButtons"><button class="ghost" id="returnView">返回漫游</button></div>
    </div>`)
  $('returnView').onclick=stopFocus
  syncShield()
}
function buildPanel(){
  const id=state.selected
  const overviewMode=!id&&!state.cutaway
  $('panel').classList.toggle('overview',overviewMode)
  $('panelTitle').classList.toggle('network',overviewMode)
  if(state.cutaway||id==='wall'){
    const e=state.event
    if(!e)return
    const p=e.pos
    const point=sourceOf(e),[x,y,h]=point
    const delta=p?Math.hypot(...p.map((v,i)=>v-point[i])):null
    const ref=`<div id="wallRef" data-${driving?'drive':'wall'}="${point.join(',')}">
      <div><b>${icon('target')}${driving?'刀盘震源':(x>0?'右':'左')+'壁震源'}</b>
      ${world.hasWall&&state.cutaway?`<button id="wallView" data-wall-view>${driving?'刀盘特写':'壁面特写'} ${icon('next')}</button>`:''}</div>
      <span>${driving?'K0+'+fmt(y,3):kp(y)}　离地 ${fmt(h,2)} m</span>
      ${driving?`<small>激发时推进 ${fmt(sampleShield(samples,e.driveTime).advanceMm,2)} mm · 阵列外</small>`:''}
    </div>`
    panelContent('震源定位',`<div class="details"><div class="dataSplit"><strong>${e.id}</strong>${clock(when(e))}<span class="grade ${e.quality==='A'?'':'warn'}">${e.quality}</span></div>
      ${ref}
      <div class="wallFit"><b>反演位置</b><span>${p?'偏差 '+fmt(delta,2)+' m':'未定位'}</span></div>
      ${p?split('横向 X',fmt(p[0],2)+' m')+split('里程 Y',fmt(p[1],2)+' m')+split('高程 Z',fmt(p[2],2)+' m'):''}
      ${split('参与台站',e.used+' / '+config.stations.length)}
      ${split('走时 RMS',Number.isFinite(e.rms)?fmt(e.rms,3)+' ms':'—')}
      ${e.sigma?split('1σ · XYZ / m',e.sigma.map(v=>fmt(v,2)).join(' / ')):''}
      <p>${e.reason}</p>
      <div class="detailButtons"><button class="primary" data-analysis>${icon('signal')}信号分析</button></div>
      </div>${eventsHTML()}`)
  } else if(id===shieldID){
    shieldPanel()
  } else if(id){
    let html=`<div class="details">${split(id,'<span id="deviceState">在线</span>')}`
    if(id.startsWith('MS')||id.startsWith('AC'))html+=hardwareGrid()
    if(id.startsWith('MS')){
      const sensor=config.stations.find(s=>s.id===id)
      const station='AC-'+pad(Math.ceil(+id.slice(-2)/3))
      html+=split('孔口里程',kp(sensor.mouth[1]))+split('接收点 / m',sensor.pos.join('，'))+split('采集规格',config.fs+' Hz · '+config.adcBits+' bit')
      html+=`<button class="deviceRow" data-device="${station}"><span>采集分站</span><b>${station}</b>${icon('next')}</button><div class="detailButtons"><button class="ghost" data-analysis>${icon('signal')}信号分析</button></div>`
    } else if(id.startsWith('AC')){
      const i=(+id.slice(-2)-1)*3
      html+=split('采集规格',config.fs+' Hz · '+config.adcBits+' bit')
      html+=config.stations.slice(i,i+3).map(s=>`<button class="deviceRow" data-device="${s.id}"><b>${s.id}</b>检波器<i class="online" data-link="${s.id}"></i>${icon('next')}</button>`).join('')
    } else {
      const keys={'CH4-01':['ch4','co'],'WIND-01':['wind','temp','humidity'],'DUST-01':['dust'],'ROOF-01':['separation','stress']}
      html+=(keys[id]||[]).map(reading).join('')
    }
    html+='</div><div class="detailButtons"><button class="ghost" id="returnView">返回漫游</button></div>'
    panelContent(deviceName(id),html)
    $('returnView').onclick=stopFocus
  } else {
    panelContent('台阵监测',`
      ${compact.matches?`<button id="shieldEntry" data-device="TBM-01" title="查看盾构机工况及刀盘正面">
        <span class="rotor"></span><strong>盾构机</strong>
        <b data-value="rpm"></b><small>r/min</small>${icon('next')}
      </button>`:''}
      <div class="arraySummary">
        <span>检波器在线<b id="msCount"></b></span>
        <span>采集分站在线<b id="acCount"></b></span>
      </div>
      <div class="arrayGrid" aria-label="检波器索引">
        ${config.stations.map(({id})=>`<button class="arrayCell" aria-label="查看检波器 ${id}" data-receiver="${id}" data-device="${id}">${id.slice(-2)}</button>`).join('')}
      </div>
      <button id="receiverLink" title="查看检波器特写与诊断">
        <span>${icon('signal')}<b id="receiverName"></b>${icon('next')}</span>
        <span id="receiverNoise"></span>
      </button>
      ${compact.matches?overview.map(reading).join(''):''}`)
  }
  step=-1
}
function updateArray(sample){
  const count=(ids,el)=>{
    const online=ids.filter(id=>!isOffline(sample,id)).length
    el.innerHTML=online+' <small>/ '+ids.length+'</small>'
    el.classList.toggle('warn',online<ids.length)
  }
  count(config.stations.map(s=>s.id),$('msCount'))
  count(Object.keys(sample.health).filter(id=>id.startsWith('AC-')),$('acCount'))
  const id=state.station,record=sample.health[id]
  all('[data-receiver]').forEach(b=>{
    const active=b.dataset.receiver===id, off=isOffline(sample,b.dataset.receiver)
    b.classList.toggle('current',active)
    b.classList.toggle('disconnected',off)
    b.title=b.dataset.receiver+(off?' · 离线':' · 在线')
  })
  $('receiverLink').dataset.device=id
  $('receiverName').textContent=id
  $('receiverNoise').textContent=record.online?'底噪 '+fmt(record.noise,4)+' mm/s':'离线，暂无采样'
  $('receiverNoise').classList.toggle('warn',!record.online)
}
function telemetry(frame,sample){
  desk.sync(state)
  const n=config.stations.length
  $('stationCount').innerHTML=`台站在线　<b>${n-sample.offline.length}</b> / ${n}`
  $('online').classList.toggle('off',!!sample.offline.length)
  if($('deviceState')){
    const off=isOffline(sample,state.selected)
    $('deviceState').textContent=off?'离线':'在线'
    $('deviceState').classList.toggle('warn',off)
    if(state.selected&&document.querySelector('.hardware'))updateHardware(sample,state.selected)
  }
  if($('receiverLink'))updateArray(sample)
  if($('shieldState'))$('shieldState').textContent=sample.shieldState
  if(state.selected===shieldID&&compact.matches)panelChip()
  all('.rotor').forEach(node=>node.style.transform='rotate('+sample.turns+'turn)')
  all('[data-link]').forEach(el=>{
    const off=isOffline(sample,el.dataset.link)
    el.classList.toggle('off',off)
    el.title=off?'离线':'在线'
  })
  all('[data-value]').forEach(el=>{
    const k=el.dataset.value
    el.textContent=fmt(sample[k],meters[k][2])
  })
  all('[data-series]').forEach(el=>{
    const k=el.dataset.series
    if(!el.clientWidth)return
    const data=samples.slice(Math.max(0,frame-99),frame+1).map(s=>s[k])
    spark(el,data,el.dataset.ink||(el.closest('.shieldMeters')?'#e9b667':'#6faee8'))
  })
}

function setupUI(){
  const selector=$('scenario')
  selector.value=driving?'drive':'wall'
  selector.onchange=()=>{
    const next=new URL(location.href)
    next.searchParams.set('scenario',selector.value)
    next.searchParams.delete('play')
    const detail=state.selected==='wall'
    next.searchParams.set('mode',detail?selector.value:state.mode)
    next.searchParams.set('t',detail?when(state.event):state.time.toFixed(2))
    if(state.playing&&!detail)next.searchParams.delete('pause')
    else next.searchParams.set('pause','1')
    location.assign(next.href)
  }
  addEventListener('pageshow',()=>selector.value=driving?'drive':'wall')
  if(driving){
    $('sourceViewLabel').textContent='刀盘特写'
    $('waveWindow').textContent='36 ms · 慢放 60 倍'
    $('trackDrive').onclick=()=>trackDrive(state.time>=events.at(-1).driveTime?events[0]:state.event||events[0])
  }
  desk=initConsole({overview,reading,events,clock,openLog:()=>toggleDrawer('events'),onStation:id=>{
    stationChange(id);state.guided=false
  }})
  $('callouts').onclick=()=>{
    state.labels=!state.labels
    pressed($('callouts'),state.labels)
  }
  $('spaceMode').onclick=()=>{
    const on=document.body.classList.toggle('spacious')
    $('spaceMode').title=on?'展开两侧面板':'收起两侧面板'
    $('spaceMode').setAttribute('aria-label',$('spaceMode').title)
    pressed($('spaceMode'),on)
    showPanel(!on)
    step=-1
  }
  for(const [id,caption] of Object.entries({home:'起点',lamp:'头灯',help:'帮助',clean:'纯净'}))$(id).dataset.caption=caption
  const options=config.stations.map(s=>`<option>${s.id}</option>`).join('')
  $('labStation').innerHTML=$('station').innerHTML=options
  stationChange(state.station)
  $('fs').textContent=`${config.fs/1000} kHz`
  $('duration').textContent=clock(config.duration).slice(0,5)
  $('scrub').max=config.duration
  $('phases').innerHTML=phases.map(([t,name],i)=>{
    const width=((phases[i+1]?.[0]??config.duration)-t)*100/config.duration
    return `<button data-phase="${t}" data-short="${i===0||i===2?name.slice(0,2):name.slice(-2)}" style="width:${width}%" title="${clock(t)}　${name}">${name}</button>`
  }).join('')
  $('marks').innerHTML=events.map(e=>`<i style="left:${when(e)/config.duration*100}%"></i>`).join('')
  $('phases').onclick=e=>{
    const b=e.target.closest('button')
    if(b)seek(+b.dataset.phase)
  }
  $('scrub').oninput=e=>seek(+e.target.value)
  $('speed').onchange=e=>state.speed=+e.target.value
  $('play').onclick=togglePlay
  $('restart').onclick=()=>{
    stationChange(tourReceiver(0));state.time=0;state.event=null;state.speed=1;$('speed').value=1
    startTour();showPanel(!compact.matches)
  }
  $('station').onchange=e=>{
    stationChange(e.target.value)
    if(!state.cutaway&&state.selected?.startsWith('MS'))focus(e.target.value)
    e.target.blur()
  }
  $('sound').onclick=()=>{
    try{
      setAudio(!state.sound&&state.mode!=='analysis');state.sound=!state.sound
      iconButton('sound',state.sound?'sound':'muted',state.sound?'关闭环境音效':'开启环境音效')
      pressed($('sound'),state.sound)
    }catch{notice('音频设备不可用')}
  }
  $('fullscreen').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{notice('当前窗口无法全屏')}
  }
  document.onfullscreenchange=()=>iconButton('fullscreen',document.fullscreenElement?'exit':'full',document.fullscreenElement?'退出全屏':'进入全屏')
  $('tour').onclick=()=>state.tour&&!state.cutaway?manual():startTour()
  $('home').onclick=()=>{mode('tour');manual();world.home()}
  $('clean').onclick=()=>clean(true)
  $('restore').onclick=()=>clean(false)
  $('lamp').onclick=()=>{
    state.headlamp=!state.headlamp;syncButtons()
    notice(state.headlamp?'已开启头灯':'已关闭头灯')
  }
  $('devices').onclick=()=>toggleDrawer('devices')
  $('help').onclick=()=>toggleDrawer('help')
  $('eventLog').onclick=()=>toggleDrawer('events')
  $('openDevices').onclick=()=>toggleDrawer('devices')
  $('openEvents').onclick=()=>toggleDrawer('events')
  $('openTools').onclick=()=>toolTray(!document.body.classList.contains('toolsOpen'))
  $('toggleScope').onclick=()=>{
    const on=document.body.classList.toggle('scopeOpen')
    $('toggleScope').setAttribute('aria-expanded',String(on))
    $('toggleScope').setAttribute('aria-label',on?'收起波形':'展开波形')
  }
  if(!document.fullscreenEnabled)$('fullscreen').hidden=true
  $('rail').addEventListener('click',()=>toolTray(false))
  compact.addEventListener('change',()=>{
    updateLayout()
    document.body.classList.remove('spacious','scopeOpen')
    pressed($('spaceMode'),false)
    $('spaceMode').title='收起两侧面板'
    $('spaceMode').setAttribute('aria-label',$('spaceMode').title)
    $('toggleScope').setAttribute('aria-expanded','false')
    $('toggleScope').setAttribute('aria-label','展开波形')
    closeDrawer()
    showPanel(!compact.matches)
  })
  $('fold').onclick=()=>showPanel(false)
  $('unfold').onclick=()=>showPanel(true)
  $('toCut').onclick=()=>mode('cutaway')
  $('labReplay').onclick=()=>$('restart').click()
  $('exitLab').onclick=()=>mode('tour')
  const holdReview=()=>{
    if(!state.guided)return
    state.guided=false;state.playing=false;state.eventLock=true;syncButtons()
  }
  $('analysis').addEventListener('pointerdown',holdReview)
  $('analysis').addEventListener('keydown',holdReview)
  $('world').addEventListener('pointerdown',()=>{
    if(state.cutaway)state.guided=false
    if(!compact.matches)return
    if(state.drawer)closeDrawer()
    if(!$('panel').hidden)showPanel(false)
    toolTray(false)
  })
  $('world').addEventListener('wheel',()=>{if(state.cutaway)state.guided=false})
  $('backSection').onclick=()=>mode('cutaway')
  $('alert').onclick=()=>choose(events[1].id,'cutaway')
  all('[data-mode]').forEach(el=>el.onclick=()=>mode(el.dataset.mode))
  document.addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    const d=btn.dataset
    if('wallView' in d)inspectSource()
    else if(d.shieldView)switchShield(d.shieldView)
    else if('shieldExit' in d)stopFocus()
    else if(d.device)focus(d.device)
    else if(d.event)choose(d.event,'cutaway')
    else if('analysis' in d)mode('analysis')
    if(e.detail>0)btn.blur()
  })
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
    if(e.key==='Escape'){closeTop();return}
    if(e.target.closest('select,input,button')||state.mode==='analysis')return
    if(e.code==='Space'){e.preventDefault();togglePlay()}
    if(e.code==='KeyH')$('lamp').click()
    if(e.code==='KeyC')clean(!state.clean)
    if(e.key==='?')toggleDrawer('help')
  })
  window.addEventListener('resize',()=>{
    if(state.mode==='analysis')requestAnimationFrame(review.paint)
    step=-1
  })
  document.addEventListener('visibilitychange',()=>{
    lastFrame=0
    if(state.sound)setAudio(!document.hidden&&state.mode!=='analysis')
  })
}

function drawStream(){
  if(compact.matches&&!document.body.classList.contains('scopeOpen'))return
  // At an exact activation the signal has yet to reach the array. Preview
  // the following 180 ms in the paused contact view and mark the emission.
  const shot=state.selected==='wall'&&!state.playing&&state.event?.driveTime===state.time
  const id=state.station, end=state.time+(shot?.18:0)
  const spectrum=record=>{
    if(!compact.matches)drawFrequency($('miniFFT'),$('freqReadout'),record,end)
  }
  if(currentSample().offline.includes(id)){
    spectrum(null)
    empty($('stream'),id+' 已离线　·　无采样数据');return
  }
  const d=streamRecord, valid=d?.id===id&&d.start<=Math.max(0,end-chartSpan)&&d.end>=end
  spectrum(valid?d:null)
  if(valid)stream($('stream'),d,end,chartSpan,shot)
  else empty($('stream'),'正在读取波形…')
  if(!valid||d.end<Math.min(config.duration,end+.6)){
    if(streamPending||performance.now()<streamRetry)return
    const start=Math.max(0,Math.floor(end)-chartSpan)
    streamPending=api(`/api/wave?id=${id}&start=${start}&end=${Math.min(config.duration,start+5)}&fft=0`)
      .then(record=>{if(id===state.station)streamRecord=record})
      .catch(e=>{notice(e.message);streamRetry=performance.now()+2000})
      .finally(()=>streamPending=null)
  }
}
function readouts(){
  const t=state.time, sample=state.sample
  const frame=Math.floor(t*10+1e-5)
  if(frame!==step){
    step=frame
    updateMotion()
    $('time').textContent=clock(t)
    telemetry(frame,sample)
    const i=phases.findLastIndex(([start])=>start<=t)
    all('[data-phase]').forEach((b,j)=>b.classList.toggle('active',i===j))
    const count=events.filter(e=>when(e)<=t).length
    if(count!==shownCount){
      const e=events[count-1]
      $('eventCount').textContent=count
      $('compactCount').textContent=count
      $('latest').innerHTML=e?`<button data-event="${e.id}" title="查看最近事件"> <b>${e.id}</b> ${clock(when(e))} <span class="grade">${e.quality}</span></button>`:'暂无触发事件'
      shownCount=count
    }
    $('alert').hidden=state.mode!=='tour'||!events[1]||t<when(events[1])||t>=59||driving||state.selected!==null
  }
  $('scrub').value=t
  $('bar').style.setProperty('--t',t*100/config.duration+'%')
  drawStream()
}

function frame(now){
  const dt=lastFrame?clamp((now-lastFrame)/1000,0,.25):0
  lastFrame=now
  const old=state.time
  if(state.playing)state.time=Math.min(config.duration,state.time+dt*state.speed)
  state.sample=sampleShield(samples,state.time)
  if(!state.eventLock){
    const next=byTime(state.time)||null
    if(next?.id!==state.event?.id) {
      state.event=next
      panelChip()
      if(state.selected==='wall'&&next){
        if(!driving)world.focus('wall',next.wall)
        if(!$('panel').hidden)buildPanel()
      }
      if(state.mode==='cutaway')buildPanel()
      if(state.mode==='analysis'&&next)review.open(next,state.station)
    }
  }
  if(state.guided){
    if(!state.cutaway&&tourReceiver(old)!==tourReceiver(state.time))stationChange(tourReceiver(state.time))
    if(old<65&&state.time>=65)mode('cutaway',true)
    if(old<80&&state.time>=80)mode('analysis',true)
  }
  if(state.playing&&state.time>=config.duration){
    state.playing=false;syncButtons()
  }
  if(state.mode!=='analysis'){
    world.update(worldState(dt))
    if(!state.clean&&now-lastTick>=33){
      lastTick=now
      readouts()
    }
  } else if(step!==Math.floor(state.time*10)){
    step=Math.floor(state.time*10)
    telemetry(step,state.sample)
    $('labReplay').hidden=state.time<config.duration
  }
  requestAnimationFrame(frame)
}

function worldState(dt){
  const atShot=state.cutaway&&state.event?.drive?sampleShield(samples,state.event.driveTime):null
  return {...state,driving,atShot,dt,selected:state.cutaway?state.station:state.selected}
}

async function bootstrap(){
  const [c,ev,tele,worldModule,audioModule]=await Promise.all([
    api('/api/config'),api('/api/events'),api('/api/telemetry'),import('./preview.js?v=3eb7bfd17b'),import('./audio.js?v=3eb7bfd17b')
  ])
  config=c;events=ev.events;samples=addShield(tele.samples);setAudio=audioModule.setAudio
  if(events.some(e=>!(driving?e.drive:e.wall)))throw Error('震源与波形记录版本不匹配，请刷新')
  phases=config.timeline.map(({t,state},i)=>[t,driving?['启动掘进','台阵巡检','随掘监测','密集破岩','单站离线'][i]:state])
  state.time=clamp(Number(url.get('t'))||0,0,config.duration)
  state.sample=sampleShield(samples,state.time)
  state.event=byTime(state.time)||null
  if(state.time<65)state.station=tourReceiver(state.time)
  setupUI()
  if(events[1])$('alert').innerHTML=`${icon('signal')} 微震触发 · ${events[1].id}　查看震源 ${icon('next')}`
  review=createReview({api,events,config,choose,stationChange,clock,save(e){
    events[events.findIndex(x=>x.id===e.id)]=e
    if(state.event?.id===e.id)state.event=e
    shownCount=-1;desk.refresh()
  }})
  $('loading').textContent='正在载入隧道与监测设备'
  $('load').style.width='16%'
  world=await worldModule.createWorld({
    canvas:$('world'),config,
    onSelect:id=>{
      if(!ready)return
      if(id==='wall'){inspectSource();return}
      if(state.cutaway&&id?.startsWith('MS')){
        stationChange(id);state.guided=false
        notice('已切换至 '+id+' 三分量波形')
      }else if(id)focus(id)
      else if(state.selected)stopFocus()
    },
    onProgress:p=>$('load').style.width=16+82*clamp(p,0,1)+'%',
    onManual:manual,
    onStation:s=>{mileage=s;if(!state.cutaway)$('mileage').textContent=kp(s)}
  })
  $('load').style.width='100%'
  showPanel(!compact.matches)
  const initial=url.get('mode')
  if((initial==='wall'||initial==='drive')&&world.hasWall){
    const event=events.findLast(e=>(e.driveTime??e.wallTime)<=state.time)||defaultEvent()
    if(driving&&url.get('play')==='1'&&url.get('pause')!=='1'&&!reduce)trackDrive(event)
    else inspectSource(event)
  }
  else if(initial==='shield')focus(shieldID)
  else if(initial==='clean')clean(true)
  else if(initial==='analysis'||initial==='cutaway')mode(initial)
  else syncButtons()
  world.update(worldState(0))
  frame(performance.now())
  ready=true
  $('boot').classList.add('done')
  setTimeout(()=>$('boot').hidden=true,420)
}
bootstrap().catch(e=>{
  console.error(e);$('loading').textContent='加载失败 · '+e.message
  $('retry').hidden=false
})
