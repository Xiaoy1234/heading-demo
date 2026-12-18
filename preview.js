import {attachZoom} from './zoom.js?v=0e0c254078'
// Reduced capability path for browsers without WebGL 2. The analyst tools stay available.
export async function createWorld(options) {
  const {canvas,onStation,onProgress}=options;
  try {
    if(!window.WebGL2RenderingContext || new URLSearchParams(location.search).has('still')) throw Error('WebGL2 unavailable');
    const world=await import('./world.js?v=0e0c254078');
    return await world.createWorld(options);
  } catch(e) {
    console.warn('三维场景不可用，启用 Cycles 静帧预览',e.message);
    canvas.hidden=true;
    const photo=document.createElement('img'),status=document.createElement('span');
    const surface=document.createElement('div');
    surface.id='world';canvas.removeAttribute('id');
    surface.style.overflow='hidden';
    photo.style.cssText='width:100%;height:100%;object-fit:cover;pointer-events:none';photo.alt='离线渲染的隧道';
    surface.append(photo);document.body.prepend(surface);
    const zoom=attachZoom(surface,{photo});
    status.textContent='静帧预览 · 当前浏览器未载入实时三维';
    status.style.cssText='position:absolute;top:21%;left:50%;transform:translateX(-50%);z-index:2;font-size:12px;white-space:nowrap;background:#071b24df;border-radius:4px;padding:6px 10px;color:#aadee2;pointer-events:none';
    document.getElementById('main').appendChild(status);
    const show=n=>{
      const url='./preview/'+n+'.png';
      if(photo.getAttribute('src')!==url){zoom.reset();photo.src=url}
      onStation([0,88.74,93.59,91.91,98.88,105.31,119.35][n]);
    };
    show(1);onProgress(1);
    return {resetZoom:zoom.reset,update({time,cutaway,selected}){
      if(cutaway){show(4);return}
      if(selected)return;
      show(time<11?1:time<19?3:time<29?2:time<38?4:time<47?1:time<52?2:time<57.5?5:time<65?6:4);
    },home(){show(1)},focus(id,view){show(id==='TBM-01'?(view==='rear'?5:6):id.startsWith('AC')?3:id.startsWith('MS')?2:4)},stopFocus(){show(4)},resize(){}};
  }
}
