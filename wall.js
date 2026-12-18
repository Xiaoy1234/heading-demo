import * as T from 'three'

import {cutterPoint} from './shield.js?v=3eb7bfd17b'

// Physical coordinates are right / chainage / up. Only the surface decal has
// a small depth bias. Its origin and the projected pin stay at the rolling contact or wall point.
export function wallSource(scene,canvas){
  const anchor=new T.Group(),decal=new T.Group()
  anchor.name='Wall source'
  scene.add(anchor);anchor.add(decal)
  decal.position.z=.008
  const pin=document.getElementById('wallMarker')
  const projection=new T.Vector3()
  function element(geometry,color,opacity=1){
    const mat=new T.MeshBasicMaterial({color,transparent:true,opacity,
      toneMapped:false,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
    mat.userData.initialOpacity=opacity
    const obj=new T.Mesh(geometry,mat)
    decal.add(obj)
    return obj
  }
  element(new T.CircleGeometry(.048,48),0xfff9de)
  element(new T.RingGeometry(.054,.074,64),0xff8622)
  element(new T.RingGeometry(.097,.102,64),0xffce7b)
  for(let i=0;i<4;i++){
    const arc=element(new T.RingGeometry(.146,.156,32,Math.PI*(i*.5+.055),Math.PI*.39),0xffc16a)
    arc.renderOrder=4
    const tick=element(new T.PlaneGeometry(.051,.007),0xffe1b0)
    const a=i*Math.PI/2
    tick.rotation.z=a
    tick.position.set(.172*Math.cos(a),.172*Math.sin(a),.001)
  }
  const tex=document.createElement('canvas');tex.width=tex.height=128
  const ctx=tex.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [f,opacity] of [[0,1],[.13,.64],[.38,.23],[.69,.058],[1,0]])g.addColorStop(f,'rgba(255,255,255,'+opacity+')')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  const halo=element(new T.PlaneGeometry(1.32,1.32),0xff7428,.9)
  halo.material.map=new T.CanvasTexture(tex);halo.material.blending=T.AdditiveBlending
  const pulses=[0,1,2].map(()=>element(new T.RingGeometry(.974,1,96),0xffaf4c))
  const hide=()=>{anchor.visible=false;pin.hidden=true}
  hide()
  function update(q,camera){
    const ev=q.event,detail=q.selected==='wall',moving=q.driving
    const age=q.time-(ev?.driveTime??ev?.wallTime??0)
    const active=q.sample.advanceRate>0
    if(q.cutaway||(moving?!active:(!ev?.wall||(!detail&&(q.selected||age<0||age>4.7))))){
      hide();return false
    }
    const [x,y,z]=moving?cutterPoint(q.sample):ev.wall
    anchor.position.set(x,z,-y)
    anchor.rotation.y=moving?Math.PI:-Math.sign(x)*Math.PI/2
    anchor.visible=true
    const cycle=moving?1.22:1.8
    const phase=(age%cycle+cycle)%cycle/cycle
    const fade=detail||moving?1:T.MathUtils.smoothstep(4.7-age,0,.65)
    for(const o of decal.children)o.material.opacity=o.material.userData.initialOpacity*fade
    halo.material.opacity=fade*(.73+.21*Math.cos(phase*2*Math.PI))
    pulses.forEach((o,i)=>{
      const p=(phase+i/3)%1
      o.scale.setScalar(.18+.69*p)
      o.material.opacity=fade*(1-p)**1.65
    })
    projection.copy(anchor.position).project(camera)
    const rect=canvas.getBoundingClientRect()
    const cx=rect.left+rect.width*(1+projection.x)*.5, cy=rect.top+rect.height*(1-projection.y)*.5
    const narrow=document.body.classList.contains('compact')
    const edge=narrow?74:document.getElementById('operations').getBoundingClientRect().right+80
    const inView=projection.z>0&&projection.z<1&&cx>edge&&cx<innerWidth-edge&&cy>rect.top+45&&cy<rect.bottom-35
    pin.hidden=!inView||q.clean
    if(pin.hidden)return false
    if(moving)pin.dataset.drive=[x,y,z].join(',')
    const event=ev?.id||''
    const text=moving?(ev&&age>=0&&age<1.2?event+' · 刀盘震源':'刀盘震源 · 破岩中'):
      event+' · '+(x>0?'右':'左')+'壁震源'
    if(pin.textContent!==text)pin.textContent=text
    if(pin.dataset.event!==event){
      pin.dataset.event=event
      if(!moving)pin.dataset.wall=ev.wall.join(',')
    }
    const offset=rect.height<150?Math.min(27,rect.height*.21):Math.min(115,Math.max(44,rect.height*.142))
    const down=cy-offset<rect.top+(narrow?80:114)
    pin.classList.toggle('lower',down)
    pin.style.setProperty('--stem',Math.max(0,offset-27)+'px')
    pin.style.left=cx+'px'
    pin.style.top=cy+(down?offset:-offset)+'px'
    return true
  }
  function hit(ray){
    if(!anchor.visible||pin.hidden)return false
    return ray.ray.distanceToPoint(anchor.position)<.28
  }
  return {update,hide,hit}
}
