import * as T from 'three'
// Project the actual front face, not a station coordinate several metres into the rock.
export function mountLabels(targets,onSelect){
  const layer=document.createElement('div')
  layer.className='ui probes'
  document.body.appendChild(layer)
  const canvas=document.getElementById("world")
  const list=[]
  for(const [id,device] of targets){
    if(!id.startsWith('MS'))continue
    const node=document.createElement('button')
    node.type='button'
    node.className='probe'
    node.setAttribute('aria-label','查看三分量检波器 '+id)
    node.innerHTML='<i></i><span><b>'+id+'</b><small>检波器</small></span>'
    node.onclick=()=>onSelect(id)
    node.hidden=true
    layer.appendChild(node)
    const anchor=device.localToWorld(new T.Vector3(.136,0,0))
    list.push({node,anchor,id,small:node.querySelector('small'),point:new T.Vector3()})
  }
  let timestamp=-1
  function update(camera,q,width,height){
    if(!q.labels||q.clean||q.selected||q.cutaway){layer.hidden=true;return}
    const now=performance.now()
    if(!layer.hidden&&now-timestamp<14)return
    timestamp=now;layer.hidden=false
    const viewport=canvas.getBoundingClientRect()
    const slim=document.body.classList.contains("compact"), limit=slim?1:3
    const left=document.getElementById('operations')?.getBoundingClientRect().right||0
    const right=document.querySelector('#panel:not([hidden])')?.getBoundingClientRect().left||width
    const visible=[]
    for(const item of list){
      const {point,anchor}=item
      item.distance=camera.position.distanceTo(anchor)
      if(item.distance<1.37||item.distance>17)continue
      point.copy(anchor).project(camera)
      if(point.z<=0||point.z>1)continue
      const x=viewport.left+(point.x+1)*viewport.width*.5, y=viewport.top+(1-point.y)*viewport.height*.5
      if(x<(slim?18:left+14)||x>right-20||y<Math.min(133,height*.23)||y>viewport.top+height*(slim?.82:.76))continue
      const dir=(x<width*.47||x<175||y<viewport.top+height*.3)&&x+161<right?1:-1
      if((dir<0&&x-left<160)||(dir>0&&x+153>right))continue
      const down=y<(slim?224:157)
      if(down&&y+75>=viewport.top+height*.78)continue
      if(slim&&y<182)continue
      item.x=x;item.y=y;item.dir=dir;item.down=down
      item.cx=x+dir*91;item.cy=y+(down?59:-59)
      visible.push(item)
    }
    const used=[]
    visible.sort((a,b)=>Number(b.id===q.station)-Number(a.id===q.station)||a.distance-b.distance)
    for(const item of visible){
      if(used.length>=limit)break
      if(used.some(o=>Math.abs(o.cx-item.cx)<136&&Math.abs(o.cy-item.cy)<92||Math.abs(o.x-item.x)<80&&Math.abs(o.y-item.y)<82))continue
      const {node,id,x,y,down,dir}=item
      const lost=q.sample?.offline?.includes(id)
      const arrival=q.event?.picks?.find(p=>p.id===id&&p.enabled)?.p
      const hit=arrival!=null&&q.time>=arrival&&q.time-arrival<1.15
      const caption=lost?'离线':hit?'P 波到达':'检波器'
      if(item.small.textContent!==caption)item.small.textContent=caption
      node.className='probe'+(dir<0?' west':'')+(down?' lower':'')+(lost?' disconnected':hit?' hit':id===q.station?' current':'')
      node.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0)'
      used.push(item)
    }
    for(const item of list)item.node.hidden=!used.includes(item)
  }
  return {update,hide:()=>layer.hidden=true}
}
