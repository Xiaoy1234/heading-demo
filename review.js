import {fmt,wave,waveTime,spectrum,spectrogram,empty} from './plots.js?v=3eb7bfd17b'
import {icon} from './icons.js?v=3eb7bfd17b'
const $=id=>document.getElementById(id)
const chart=['wave','fft','spectrogram']
const columns=['id','p','snr','residual']

function setupLab(){
  const panel=$('analysis')
  const choice=$('eventChoice').parentElement
  choice.insertAdjacentHTML('beforebegin',`<button id="previousEvent" class="changeEvent icon" aria-label="上一事件" title="上一事件">${icon('next')}</button>`)
  choice.insertAdjacentHTML('afterend',`<button id="nextEvent" class="changeEvent icon" aria-label="下一事件" title="下一事件">${icon('next')}</button>`)
  panel.querySelector('.labTop').insertAdjacentHTML('afterend',`
    <div class="labPages" role="group" aria-label="复核视图">
      <button id="inspectWave" aria-pressed="true">${icon('signal')}波形频谱</button>
      <button id="inspectFit" aria-pressed="false">${icon('target')}定位复核<span id="fitGrade"></span></button>
    </div>`)
  $('waveTitle').insertAdjacentHTML('afterbegin',icon('signal'))
  const charts=panel.querySelectorAll('.plot:not(.waveform) .lineTitle h3')
  const symbols=['M3 20h18M5 16v-5m4 5V4m4 12V8m4 8v-6m4 6v-2','M3 4h18v16H3zM3 10h18M3 15h18M8 4v16m7-16v16']
  charts.forEach((h,i)=>h.insertAdjacentHTML('afterbegin',`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="${symbols[i]}"/></svg>`))
  const arrivals=panel.querySelector('.waveStats>span')
  arrivals.id='arrivals'
  arrivals.title='P、S 初至相对目录事件时刻，Δt 为两者的时差'
  arrivals.innerHTML='<span><b class="pColor">P</b><strong id="pAt"></strong> ms</span><span><b class="sColor">S</b><strong id="sAt"></strong> ms</span><span>Δt<strong id="sMinusP"></strong> ms</span>'
  $('bands').before($('pickHint'))
  $('bands').querySelector('button').setAttribute('aria-pressed','true')
  $('bands').lastElementChild.setAttribute('aria-pressed','false')
  $('earlier').insertAdjacentHTML('beforebegin','<span>P 波微调</span>')
  $('fft').insertAdjacentHTML('afterend','<div id="fftCursor" hidden><span></span></div>')
  $('fft').tabIndex=0
  $('fft').title='移动光标或聚焦后按左右键查看各频点幅值'
  $('fft').setAttribute('aria-label','三分量合成单边幅度谱，左右键查看各频点')
  const headings=Array.from(panel.querySelectorAll('thead th')).slice(1)
  headings.forEach((th,i)=>{
    const title=(i===3?'按残差绝对值':'按'+th.textContent.split(' /')[0])+'排序'
    th.innerHTML=`<button data-order="${columns[i]}" aria-label="${title}" title="${title}">${th.textContent}${icon('down')}</button>`
  })
}

export function createReview({api,events,config,choose,stationChange,save,clock}){
  let event=null,sid=null,signal=null,band=0,version=0,request=0,busy=false
  let order='id',direction=1,bin=0,waiting=''
  const edits=new Map()
  const draft=()=>edits.get(event.id) || event.picks
  const dirty=()=>edits.has(event.id)
  const pick=()=>draft().find(p=>p.id===sid)

  setupLab()
  function tab(review){
    $('analysis').classList.toggle('reviewing',review)
    $('inspectWave').setAttribute('aria-pressed',String(!review))
    $('inspectFit').setAttribute('aria-pressed',String(review))
    $('analysis').scrollTop=0
    if(!review)paint()
  }
  $('inspectFit').onclick=()=>tab(true)
  $('inspectWave').onclick=()=>tab(false)
  $('previousEvent').onclick=()=>choose(events[$('eventChoice').selectedIndex-1].id)
  $('nextEvent').onclick=()=>choose(events[$('eventChoice').selectedIndex+1].id)
  $('eventChoice').innerHTML=events.map(e=>`<option value="${e.id}">${e.id}　${clock(e.driveTime??e.t)}</option>`).join('')
  $('eventChoice').onchange=e=>choose(e.target.value)
  $('labStation').onchange=e=>setStation(e.target.value)
  $('bands').onclick=e=>{
    const btn=e.target.closest('[data-filter]')
    if(!btn||band===+btn.dataset.filter)return
    band=+btn.dataset.filter
    $('bands').querySelectorAll('button').forEach(b=>{
      b.classList.toggle('active',b===btn)
      b.setAttribute('aria-pressed',String(b===btn))
    })
    fetchSignal()
  }
  $('picks').addEventListener('click',e=>{
    const row=e.target.closest('tr')
    if(row&&!e.target.closest('label,input')){
      setStation(row.dataset.id)
      if($('inspectWave').offsetWidth)tab(false)
    }
  })
  $('picks').closest('table').tHead.onclick=e=>{
    const field=e.target.closest('[data-order]')?.dataset.order
    if(!field)return
    direction=order===field?-direction:field==='residual'?-1:1
    order=field
    renderTable()
    $('picks').closest('.tableWrap').scrollTop=0
  }
  $('picks').addEventListener('change',e=>{
    if(e.target.type!=='checkbox')return
    const id=e.target.closest('tr').dataset.id
    amend(id,{enabled:e.target.checked})
    e.target.closest('tr').classList.toggle('excluded',!e.target.checked)
  })
  const editor=$('wave')
  let dragging=null,touchOrigin=null
  editor.onpointerdown=e=>{
    if(!signal||busy||pick().p==null||!e.isPrimary||e.button!==0||e.offsetX<51||e.offsetX>editor.clientWidth-18)return
    editor.focus({preventScroll:true})
    editor.setPointerCapture(e.pointerId)
    dragging=e.pointerId
    touchOrigin=e.pointerType==='touch'?[e.clientX,e.clientY]:null
    if(!touchOrigin)changeP(waveTime(editor,signal,e.offsetX))
  }
  editor.onpointermove=e=>{
    if(!signal)return
    if(dragging===e.pointerId&&!busy){
      if(touchOrigin){
        const dx=Math.abs(e.clientX-touchOrigin[0]),dy=Math.abs(e.clientY-touchOrigin[1])
        if(dx<6&&dy<6)return
        if(dy>dx){dragging=null;return}
        touchOrigin=null
      }
      changeP(waveTime(editor,signal,e.offsetX))
    }
    wave(editor,signal,event.t,pick(),e.offsetX)
  }
  editor.onpointerup=e=>{
    if(dragging!==e.pointerId)return
    if(signal&&!busy)changeP(waveTime(editor,signal,e.offsetX))
    editor.releasePointerCapture(e.pointerId)
    dragging=null
  }
  editor.onlostpointercapture=editor.onpointercancel=()=>{dragging=null}
  editor.onpointerleave=()=>{ if(signal)wave(editor,signal,event.t,pick()) }
  const finePick=step=>{
    if(signal&&!busy&&pick().p!=null)changeP(pick().p+step/config.fs)
  }
  $('earlier').onclick=()=>finePick(-1)
  $('later').onclick=()=>finePick(1)
  $('wave').onkeydown=e=>{
    if(!signal||busy||pick().p==null||!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault();e.stopPropagation()
    finePick(e.key==='ArrowLeft'?-1:1)
  }
  $('reset').onclick=()=>refit(true)
  $('solve').onclick=()=>refit(false)

  // Read a true FFT bin from the same one-sided spectrum as plots.js.
  const fft=$('fft'),cursor=$('fftCursor')
  function binReadout(i){
    const f=signal?.fft
    if(!f?.hz.length)return
    bin=Math.max(0,Math.min(f.hz.length-1,i))
    const hz=f.hz[bin],w=fft.clientWidth,x=53+(w-63)*hz*2/signal.fs
    cursor.hidden=false
    cursor.style.left=x+'px'
    cursor.classList.toggle('flip',x>w/2)
    cursor.firstChild.textContent=`${fmt(hz,0)} Hz · ${fmt(f.amp[bin],5)} mm/s`
  }
  fft.onpointermove=fft.onpointerdown=e=>{
    if(!signal)return
    binReadout(Math.round((e.offsetX-53)/(fft.clientWidth-63)*signal.x.length/2))
  }
  fft.onfocus=()=>{if(signal)binReadout(Math.round(signal.freq*signal.x.length/signal.fs))}
  fft.onpointerleave=fft.onblur=()=>cursor.hidden=true
  fft.onkeydown=e=>{
    if(!signal||!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault();e.stopPropagation()
    binReadout(bin+(e.key==='ArrowLeft'?-1:1))
  }

  function arrivals(){
    const {p,s}=pick()
    $('pAt').textContent=p==null?'—':fmt((p-event.t)*1000,2)
    $('sAt').textContent=s==null?'—':fmt((s-event.t)*1000,2)
    const diff=$('sMinusP')
    diff.textContent=s==null||p==null?'—':fmt((s-p)*1000,2)
    diff.classList.toggle('warn',s!=null&&p!=null&&s<p)
  }
  function changeP(p){
    if(pick().p==null||pick().p===p||p<signal.start||p>=signal.end||Math.abs(event.t-p)>.1)return
    amend(sid,{p})
    arrivals()
    if(order==='p')renderTable()
    else $('picks').querySelector(`tr[data-id="${sid}"] .pValue`).textContent=fmt(1000*(p-event.t),2)
    wave($('wave'),signal,event.t,pick())
  }
  function amend(id,values){
    if(!dirty()) edits.set(event.id,event.picks.map(p=>({...p})))
    Object.assign(draft().find(p=>p.id===id),values)
    refreshNote()
  }
  async function refit(reset){
    if(busy)return
    busy=true
    const token=++request, id=event.id
    const picks=reset?[]:draft().map(({id,p,enabled})=>({id,p,enabled}))
    renderTable(); refreshNote()
    try {
      const next=await api('/api/locate',{id,picks})
      if(request!==token)return
      edits.delete(id)
      event=next
      save(next)
      summary(); arrivals()
      refreshNote(reset?'已还原自动拾取':'定位计算完成')
    } catch(e) {
      if(request===token){
        $('reviewNote').textContent=e.message
        $('reviewNote').classList.add('warn')
      }
    } finally {
      if(request===token){
        busy=false; renderTable()
        $('solve').disabled=$('reset').disabled=false
        if(signal)wave($('wave'),signal,event.t,pick())
      }
    }
  }
  function refreshNote(message=''){
    $('solve').disabled=$('reset').disabled=busy&&!message
    $('fitLabel').textContent=dirty()?'上次定位':'定位结果'
    $('fitGrade').textContent=dirty()?'待重算':event.quality
    $('fitGrade').classList.toggle('warn',dirty()||event.quality!=='A')
    const warn=dirty()||!event.pos
    $('reviewNote').classList.toggle('warn',warn)
    if(busy&&!message)$('reviewNote').textContent='正在重算震源位置…'
    else if(dirty())$('reviewNote').textContent=`已选 ${draft().filter(p=>p.enabled).length} 台，拾取有改动。当前坐标与残差为上次结果，请重新定位。`
    else $('reviewNote').textContent=(message?message+'。':'')+event.reason+'。P 到时相对目录时刻，坐标为局部米制。'
  }
  function summary(){
    const q=event.quality
    const items=['X 横向','Y 里程','Z 高度','RMS / ms']
    $('quality').innerHTML=`<div class="dataSplit"><h3>${icon('target')}<span id="fitLabel">定位结果</span><b title="定位质量等级" class="grade ${q==='A'?'':'warn'}">${q}</b></h3><span class="fitUsage" style="--portion:${event.used/config.stations.length*100}%">${event.used} / ${config.stations.length} 台参与</span></div>
      <div class="coords">${items.map((name,i)=>`<div>${name}<b>${i<3?fmt(event.pos?.[i],2):fmt(event.rms,3)}</b></div>`).join('')}</div>
      <div class="sigma">位置标准差 · 1σ　${event.sigma?event.sigma.map((v,i)=>'XYZ'[i]+' '+fmt(v,2)+' m').join('　'):'—'}</div>`
    $('quality').title=event.sigma?'位置标准差（米）　'+event.sigma.map(v=>fmt(v,2)).join(' / '):event.reason
    $('labContext').innerHTML=`<span></span><span><b class="pColor">Vp</b> ${config.vp} m/s</span><span><b class="sColor">Vs</b> ${config.vs} m/s</span>`
    $('labContext').firstChild.textContent=config.medium
  }
  function renderTable(){
    const old=$('picks').parentElement.parentElement.scrollTop
    const rows=[...draft()]
    const range=Math.max(.5,...rows.map(p=>Math.abs(p.residual||0)))
    $('analysis').querySelectorAll('[data-order]').forEach(b=>{
      b.parentElement.setAttribute('aria-sort',b.dataset.order===order?(direction===1?'ascending':'descending'):'none')
    })
    rows.sort((a,b)=>{
      if(a[order]==null||b[order]==null)return Number(a[order]==null)-Number(b[order]==null)
      if(order==='id')return direction*a.id.localeCompare(b.id)
      if(order==='residual')return direction*(Math.abs(a.residual)-Math.abs(b.residual))
      return direction*(a[order]-b[order])
    })
    $('picks').innerHTML=rows.map(p=>`<tr data-id="${p.id}" class="${p.enabled?'':'excluded'} ${sid===p.id?'active':''}">
      <td><label><input type="checkbox" aria-label="${p.id} 参与定位" ${p.enabled?'checked':''} ${p.p==null||busy?'disabled':''}></label></td>
      <td><button>${p.id}</button></td><td class="pValue">${p.p==null?'缺测':fmt((p.p-event.t)*1000,2)}</td>
      <td>${fmt(p.snr,1)}</td><td class="${Math.abs(p.residual)>.5?'warn':''}"><div class="residual">
        ${p.residual==null?'':`<i title="零点居中，范围 ±${fmt(range,3)} ms" style="--offset:${50*Math.min(0,p.residual)/range}%;--length:${50*Math.abs(p.residual)/range}%"></i>`}${fmt(p.residual,3)}</div></td>
    </tr>`).join('')
    $('picks').parentElement.parentElement.scrollTop=old
  }
  function setStation(id){
    sid=id
    $('labStation').value=sid
    arrivals()
    stationChange(sid)
    $('picks').querySelectorAll('tr').forEach(row=>row.classList.toggle('active',row.dataset.id===sid))
    fetchSignal()
  }
  function paint(){
    cursor.hidden=true
    if(!signal){if(waiting)for(const el of chart)empty($(el),waiting);return}
    wave($('wave'),signal,event.t,pick())
    spectrum($('fft'),signal)
    spectrogram($('spectrogram'),signal,event.t)
  }
  function status(message){
    cursor.hidden=true
    waiting=message
    for(const el of chart)empty($(el),message)
    $('earlier').disabled=$('later').disabled=true
    $('stats').textContent=''
    $('pickHint').textContent=''
  }
  async function fetchSignal(){
    const seq=++version
    dragging=null
    signal=null
    status('正在读取记录…')
    try {
      const d=await api(`/api/wave?id=${sid}&start=${event.t-.025}&end=${event.t+.1}&filter=${band}`)
      if(seq!==version)return
      if(d.x.some(v=>v==null)){ status('台站离线，未采集到波形'); return }
      signal=d
      $('stats').innerHTML=`<span>峰值 <strong>${fmt(d.peak,3)}</strong> mm/s</span><span>主频 <strong>${fmt(d.freq,0)}</strong> Hz</span>`
      $('earlier').disabled=$('later').disabled=pick().p==null
      $('pickHint').textContent=pick().p!=null?'横拖改拾 P 波':'无有效 P 波拾取'
      paint()
    } catch(e) {if(seq===version)status(e.message)}
  }
  function open(e,id){
    request++; busy=false
    event=e;sid=id
    $('eventChoice').value=e.id
    $('previousEvent').disabled=$('eventChoice').selectedIndex<=0
    $('nextEvent').disabled=$('eventChoice').selectedIndex>=events.length-1
    $('sampling').textContent=`${config.fs/1000} kHz · mm/s`
    summary();renderTable();refreshNote();setStation(sid)
  }
  return {open,paint}
}
