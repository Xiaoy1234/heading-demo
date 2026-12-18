// Magnification is applied after the tour camera, never by moving the viewer
// through a wall. Offsets are fractions of the visible scene, not screen pixels.
export function attachZoom(surface,{onDrag,onTap,photo}={}){
  const byId=id=>document.getElementById(id)
  const controls=byId('zoomControls'),readout=byId('zoomReset')
  const minus=byId('zoomOut'),plus=byId('zoomIn')
  const steps=[.7,.85,1,1.25,1.5,2,2.5,3],min=photo?1:steps[0],max=steps.at(-1)
  let scale=1,dx=0,dy=0,baseX=0,baseY=0
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
  function apply(next,origin={x:0,y:0,scale,dx,dy},target=origin){
    next=clamp(next,min,max)
    const ratio=next/origin.scale,limit=Math.max(0,(next-1)*.5)
    // Keep the ray under the old midpoint at the new midpoint. Limit the
    // translation to the area gained by magnifying, including when pinching back.
    dx=clamp((origin.x+origin.dx+baseX)*ratio-target.x-baseX,-limit,limit)
    dy=clamp((origin.y+origin.dy+baseY)*ratio-target.y-baseY,-limit,limit)
    scale=next
    const label=Number(scale.toFixed(2))+'×'
    if(readout.textContent!==label)readout.textContent=label
    readout.setAttribute('aria-label','当前 '+label+'，点击恢复原始缩放')
    minus.disabled=scale<=min
    plus.disabled=scale>=max
    controls.classList.toggle('magnified',scale!==1)
    if(photo)photo.style.transform='translate('+(-100*dx)+'%,'+(-100*dy)+'%) scale('+scale+')'
  }
  const points=new Map()
  let pair=null,multi=false
  function clear(){points.clear();pair=null;multi=false}
  function reset(){clear();apply(1)}
  function measure(){
    const [a,b]=points.values()
    const rect=surface.getBoundingClientRect()
    return {
      scale,dx,dy,
      x:((a.x+b.x)*.5-rect.left)/rect.width-.5,
      y:((a.y+b.y)*.5-rect.top)/rect.height-.5,
      span:Math.max(12,Math.hypot(a.x-b.x,a.y-b.y))
    }
  }
  // Touching a projected station label and the scene together must behave
  // just like two touches on the scene. Capture both at the scene surface.
  document.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch'||e.button!==0)return
    const label=e.target.closest('.probe')
    if(e.target!==surface&&!label)return
    const x=e.clientX,y=e.clientY
    surface.setPointerCapture(e.pointerId)
    points.set(e.pointerId,{x,y,x0:x,y0:y,drag:false,label})
    if(points.size>=2)multi=true
    pair=points.size===2?measure():null
  },true)
  surface.addEventListener('pointermove',e=>{
    const p=points.get(e.pointerId)
    if(!p)return
    const x=e.clientX-p.x,y=e.clientY-p.y
    p.x=e.clientX;p.y=e.clientY
    if(multi){
      if(pair&&points.size===2){
        const next=measure()
        // Pointer events arrive one finger at a time. Reference both to
        // the gesture start so intermediate clamping cannot change the scale
        // during a parallel two-finger pan at a zoom limit.
        apply(pair.scale*next.span/pair.span,pair,next)
      }
      return
    }
    if(!p.drag&&Math.hypot(p.x-p.x0,p.y-p.y0)<7)return
    p.drag=true
    if(!photo&&!onDrag?.(x,y,scale))return
    if(scale>1)apply(scale,undefined,{x:x/surface.clientWidth,y:y/surface.clientHeight})
  })
  function finish(e){
    const p=points.get(e.pointerId)
    if(!p)return
    const tap=e.type==='pointerup'&&!multi&&!p.drag&&Math.hypot(e.clientX-p.x0,e.clientY-p.y0)<7
    points.delete(e.pointerId)
    pair=points.size===2?measure():null
    if(!points.size){
      if(multi&&Math.abs(scale-1)<.025)apply(1)
      multi=false
    }
    if(tap){
      if(p.label)p.label.click()
      else onTap?.(e)
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,finish)
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})
  window.addEventListener('resize',clear)
  plus.onclick=()=>apply(steps.find(n=>n>scale+.005)??max)
  minus.onclick=()=>apply(steps.findLast(n=>n<scale-.005)??min)
  readout.onclick=reset
  controls.hidden=false
  reset()
  return {reset,project(camera,w,h,zoom=1,x=0,y=0){
    baseX=x;baseY=y
    camera.zoom=zoom*scale
    if(x||y||dx||dy)camera.setViewOffset(w,h,(x+dx)*w,(y+dy)*h,w,h)
    else if(camera.view?.enabled)camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }}
}
