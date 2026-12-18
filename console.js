import {cutterDial,updateDial} from './cutter-dial.js?v=3eb7bfd17b'
import {icon} from './icons.js?v=3eb7bfd17b'
import {fmt} from './plots.js?v=3eb7bfd17b'
const timestamp=e=>e.driveTime??e.t
const $=id=>document.getElementById(id)
const accents={ch4:'#54ebce',wind:'#6cbfff',dust:'#f7b567',temp:'#f48c81',separation:'#ac9eff'}
const powerField=(key,label,unit)=>`<span>${label}<b data-value="${key}"></b><small>${unit}</small></span>`

// All desktop readouts share the same telemetry and playback cursor as the scene.
export function initConsole({overview,reading,events,clock,openLog,onStation}) {
  for(const [key,label] of Object.entries({tour:'巡游',home:'起点',lamp:'头灯',devices:'设备',callouts:'标注',clean:'纯净',help:'帮助'})){
    $(key).insertAdjacentHTML('beforeend','<span class="deskOnly">'+label+'</span>')
  }
  const operations=$('operations')
  operations.innerHTML=`
    <section class="rig glass">
      <div class="panelTitle"><h2>${icon('disc')}盾构机工况</h2><span id="driveMode"></span></div>
      <button id="${document.body.classList.contains('wide')?'shieldEntry':'dialLink'}" data-device="TBM-01" title="查看刀盘和盾尾" aria-label="进入盾构机特写">
        ${cutterDial()}
        <span class="revs"><strong>TBM-01 ${icon('next')}</strong>刀盘转速<span><b data-value="rpm"></b> r/min</span></span>
      </button>
      <div class="powerNumbers">
        ${powerField('torque','扭矩','kN·m')}${powerField('thrust','总推力','kN')}${powerField('advanceRate','推进速率','mm/min')}
      </div>
    </section>
    <section class="ambient glass">
      <div class="panelTitle"><h2>${icon('wind')}环境监测</h2><span>近 10 秒</span></div>
      <div class="ambientMeters">${overview.map(reading).join('')}</div>
    </section>
    <section class="travel glass">
      <div class="panelTitle"><h2>${icon('signal')}初至时序</h2><span id="travelId"></span></div>
      <div class="arrivalLegend"><span><i></i>P 波</span><span><i></i>S 波</span><span>相对到时 / ms</span></div>
      <div id="arrivalList"></div>
      <p>按 P 波到时排序，点选台站切换波形</p>
    </section>`
  for(const line of operations.querySelectorAll('.meter')){
    const k=line.querySelector('canvas').dataset.series
    line.style.setProperty('--ink',accents[k])
    line.querySelector('span').insertAdjacentHTML('afterbegin',icon(k==='separation'?'layers':k))
    line.querySelector('canvas').dataset.ink=accents[k]
  }
  const catalogue=$('catalogue')
  catalogue.innerHTML=`<button id="deskLog" title="展开全部事件"><span>${icon('log')}事件回放</span><span id="triggered"></span>${icon('next')}</button>
  <div class="eventColumns"><span>编号</span><span>时刻</span><span title="所有参与台站中的最大峰值">峰值 mm/s</span><span>质量</span></div>
  <div id="recordList"></div>`
  $('deskLog').onclick=openLog
  $('arrivalList').onclick=e=>{
    const station=e.target.closest('[data-pick]')?.dataset.pick
    if(station)onStation(station)
  }
  const dial=operations.querySelector('.cutterDial')
  let lastCount=-1, lastEvent, lastStation
  function refresh(){
    $('recordList').innerHTML=events.map(e=>{
      const peaks=e.picks.filter(p=>p.enabled&&Number.isFinite(p.peak)).map(p=>p.peak)
      return `<button class="eventColumns" data-event="${e.id}" title="查看 ${e.id} 震源">
        <b>${e.id}</b><span>${clock(timestamp(e))}</span><span>${peaks.length?fmt(Math.max(...peaks),2):'—'}</span><span class="grade ${e.quality==='A'?'':'warn'}">${e.quality}</span></button>`
    }).join('')
    lastCount=-1; lastEvent=null
  }
  refresh()
  function arrivals(e){
    $('travelId').textContent=e.id
    const lag=t=>Number.isFinite(t)?(t-e.t)*1000:null
    const picks=e.picks.slice().sort((a,b)=>(a.p??Infinity)-(b.p??Infinity))
    const times=picks.flatMap(p=>[lag(p.p),lag(p.s)]).filter(Number.isFinite)
    const min=Math.min(0,...times),span=Math.max(1,...times)-min
    const tick=(t,kind)=>t===null?'':`<i class="${kind}" style="left:${100*(t-min)/span}%"></i>`
    $('arrivalList').innerHTML=picks.map(p=>{
      const a=lag(p.p),b=lag(p.s)
      return `<button data-pick="${p.id}" class="${p.enabled?'':'ignored'}" title="${p.id} · P ${fmt(a,2)} ms · S ${fmt(b,2)} ms${p.enabled?'':' · 未参与定位'}">
        <b>${p.id}</b><span>${tick(a,'pTick')}${tick(b,'sTick')}</span><em>${fmt(a,2)}</em></button>`
    }).join('')
    lastStation=null
  }
  function sync(state){
    if(!document.body.classList.contains('wide')||state.mode==='analysis')return
    if(state.cutaway&&state.event){
      if(lastEvent!==state.event){lastEvent=state.event;arrivals(state.event)}
      if(lastStation!==state.station){
        lastStation=state.station
        for(const b of $('arrivalList').children)b.classList.toggle('active',b.dataset.pick===lastStation)
      }
    } else {
      updateDial(dial,state.sample)
      $('driveMode').textContent=state.sample.shieldState
    }
    const count=events.filter(e=>timestamp(e)<=state.time).length
    if(lastCount===count)return
    lastCount=count
    $('triggered').textContent='已触发 '+count+' / '+events.length
    const list=$('recordList')
    for(const [i,button] of [...list.children].entries()){
      button.classList.toggle('past',i<count)
      button.classList.toggle('active',i===count-1)
    }
    const current=list.children[Math.max(0,count-1)]
    if(current)list.scrollTop=current.offsetTop-current.offsetHeight
  }
  return {sync,refresh}
}
