// Reduced capability path for browsers without WebGL 2. The analyst tools stay available.
export async function createWorld(options) {
  const {canvas,onStation,onProgress}=options;
  try {
    if(!window.WebGL2RenderingContext || new URLSearchParams(location.search).has('still')) throw Error('WebGL2 unavailable');
    const world=await import('./world.js');
    return await world.createWorld(options);
  } catch(e) {
    console.warn('三维场景不可用，启用 Cycles 静帧预览',e.message);
    canvas.hidden=true;
    const photo=document.createElement('img'),status=document.createElement('span');
    photo.id='world';canvas.removeAttribute('id');
    photo.style.cssText='object-fit:cover;pointer-events:none';photo.alt='离线渲染的巷道';
    document.body.prepend(photo);
    status.textContent='静帧预览 · 当前浏览器未载入实时三维';
    status.style.cssText='position:absolute;top:21%;left:50%;transform:translateX(-50%);z-index:2;font-size:12px;white-space:nowrap;background:#071b24df;border-radius:4px;padding:6px 10px;color:#aadee2;pointer-events:none';
    document.getElementById('main').appendChild(status);
    const show=n=>{
      const url='./preview/'+n+'.png';
      if(photo.getAttribute('src')!==url)photo.src=url;
      onStation([0,107,105,118,99.7][n]);
    };
    show(1);onProgress(1);
    return {update({time,cutaway,selected}){
      if(cutaway){show(4);return}
      if(selected)return;
      show(time<10?1:time<16?4:time<30?2:time<45?1:3);
    },home(){show(1)},focus(id){show(id==='RH-01'?1:2)},stopFocus(){show(4)},resize(){}};
  }
}
