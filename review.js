import {fmt,wave,waveTime,spectrum,spectrogram,empty} from './plots.js'
const $=id=>document.getElementById(id)
const chart=['wave','fft','spectrogram']

export function createReview({api,events,config,choose,stationChange,save,clock}){
  let event=null,sid=null,signal=null,band=0,version=0,request=0,busy=false
  const edits=new Map()
  const draft=()=>edits.get(event.id) || event.picks
  const dirty=()=>edits.has(event.id)
  const pick=()=>draft().find(p=>p.id===sid)

  $('eventChoice').innerHTML=events.map(e=>`<option value="${e.id}">${e.id}　${clock(e.t)}</option>`).join('')
  $('eventChoice').onchange=e=>choose(e.target.value)
  $('labStation').onchange=e=>setStation(e.target.value)
  $('bands').onclick=e=>{
    const btn=e.target.closest('[data-filter]')
    if(!btn||band===+btn.dataset.filter)return
    band=+btn.dataset.filter
    $('bands').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b===btn))
    fetchSignal()
  }
  $('picks').addEventListener('click',e=>{
    const row=e.target.closest('tr')
    if(row&&e.target.type!=='checkbox')setStation(row.dataset.id)
  })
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

  function changeP(p){
    if(pick().p==null||pick().p===p||p<signal.start||p>=signal.end||Math.abs(event.t-p)>.1)return
    amend(sid,{p})
    $('picks').querySelector(`tr[data-id="${sid}"] .pValue`).textContent=fmt(1000*(p-event.t),2)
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
      summary()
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
    const warn=dirty()||!event.pos
    $('reviewNote').classList.toggle('warn',warn)
    if(busy&&!message)$('reviewNote').textContent='正在重算震源位置…'
    else if(dirty())$('reviewNote').textContent=`已选 ${draft().filter(p=>p.enabled).length} 台，拾取有改动。当前坐标与残差为上次结果，请重新定位。`
    else $('reviewNote').textContent=(message?message+'。':'')+event.reason+'。P 到时相对目录时刻，坐标为局部米制。'
  }
  function summary(){
    const q=event.quality
    const items=['X 横向','Y 里程','Z 高度','RMS / ms']
    $('quality').innerHTML=`<div class="dataSplit"><h3>定位结果 <b class="grade ${q==='A'?'':'warn'}">${q}</b></h3><span>${event.used} / ${config.stations.length} 台参与</span></div>
      <div class="coords">${items.map((name,i)=>`<div>${name}<b>${i<3?fmt(event.pos?.[i],2):fmt(event.rms,3)}</b></div>`).join('')}</div>
      <div class="sigma">位置标准差 · 1σ　${event.sigma?event.sigma.map((v,i)=>'XYZ'[i]+' '+fmt(v,2)+' m').join('　'):'—'}</div>`
    $('quality').title=event.sigma?'位置标准差（米）　'+event.sigma.map(v=>fmt(v,2)).join(' / '):event.reason
    $('labContext').textContent=`${config.medium}　·　Vp ${config.vp} m/s　·　Vs ${config.vs} m/s`
  }
  function renderTable(){
    const old=$('picks').parentElement.parentElement.scrollTop
    $('picks').innerHTML=draft().map(p=>`<tr data-id="${p.id}" class="${p.enabled?'':'excluded'} ${sid===p.id?'active':''}">
      <td><input type="checkbox" aria-label="${p.id} 参与定位" ${p.enabled?'checked':''} ${p.p==null||busy?'disabled':''}></td>
      <td><button>${p.id}</button></td><td class="pValue">${p.p==null?'缺测':fmt((p.p-event.t)*1000,2)}</td>
      <td>${fmt(p.snr,1)}</td><td class="${Math.abs(p.residual)>.5?'warn':''}">${fmt(p.residual,3)}</td>
    </tr>`).join('')
    $('picks').parentElement.parentElement.scrollTop=old
  }
  function setStation(id){
    sid=id
    $('labStation').value=sid
    stationChange(sid)
    $('picks').querySelectorAll('tr').forEach(row=>row.classList.toggle('active',row.dataset.id===sid))
    fetchSignal()
  }
  function paint(){
    if(!signal)return
    wave($('wave'),signal,event.t,pick())
    spectrum($('fft'),signal)
    spectrogram($('spectrogram'),signal,event.t)
  }
  function status(message){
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
      $('stats').textContent=`峰值 ${fmt(d.peak,3)} mm/s　主频 ${fmt(d.freq,0)} Hz`
      $('earlier').disabled=$('later').disabled=pick().p==null
      $('pickHint').textContent=pick().p!=null?(matchMedia('(pointer:coarse), (max-width:699px)').matches?'轻触或横拖拾取 P 波 · ± 微调':'单击或拖动改拾 P 波 · ← → 微调'):'无有效 P 波拾取'
      paint()
    } catch(e) {if(seq===version)status(e.message)}
  }
  function open(e,id){
    request++; busy=false
    event=e;sid=id
    $('eventChoice').value=e.id
    $('waveTitle').textContent='三分量波形'
    $('sampling').textContent=`${config.fs/1000} kHz · mm/s`
    summary();renderTable();refreshNote();setStation(sid)
  }
  return {open,paint}
}
