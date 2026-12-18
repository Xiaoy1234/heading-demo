import {MeshoptDecoder} from './vendor/meshopt_decoder.js';
import * as T from 'three';
import {attachZoom} from './zoom.js?v=3eb7bfd17b';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {mountLabels} from './probes.js?v=3eb7bfd17b';
import {mix} from './audio.js?v=3eb7bfd17b';
import {installShield,cutterPoint} from './shield.js?v=3eb7bfd17b';
import {wallSource} from './wall.js?v=3eb7bfd17b';
import {makeSection} from './section.js?v=3eb7bfd17b';
const V=(x,y,z)=>new T.Vector3(x,z,-y), UP=new T.Vector3(0,1,0);
const clamp=T.MathUtils.clamp, PI=Math.PI;
const route=[
 [0,.26,87.03,1.48, -.24,101.40,2.21,61],
 [7,.16,88.83,1.53, -.16,101.12,2.12,61],
 [11,-.32,90.44,1.56, -1.61,93.49,1.68,58],
 [15,-.88,91.96,1.59, -2.25,92.61,1.56,49],
 [18,-1.03,92.64,1.58, -2.37,93.37,1.51,50],
 [22,-1.90,93.73,1.545, -2.49,94,1.371,46],
 [25,-1.963,93.93,1.515, -2.49,94,1.369,47],
 [29,-.74,93.56,1.63, -1.48,94.59,2.04,58],
 [32,-.16,92.58,1.90, .71,94,4.36,50],
 [35,.41,93.49,3.50, .7,94.08,4.32,35],
 [36.5,.49,93.64,3.62, .7,94.08,4.32,35],
 [39.3,.42,95.29,1.74, -2.57,100,1.72,61],
 [41.5,.19,97.05,1.61, -2.57,100,1.72,57],
 [44,.32,100.5,1.56, .17,110.51,2.18,60],
 [47,.77,104.33,1.56, 2.02,106.35,1.55,54],
 [49,1.824,105.56,1.64, 2.48,106,1.466,45],
 [50.5,1.89,105.82,1.57, 2.48,106,1.463,46],
 [52.6,.51,104.46,1.62, 2.57,108,1.45,58],
 [53.7,.34,104.65,1.6, 2.57,108,1.45,58],
 [55.5,.18,105.22,1.51, .09,111.02,1.95,59],
 [57.5,-.16,106.52,1.47, .21,111.88,1.94,58],
 [65,0,105.29,1.57,0,111.54,1.93,60],
 [90,.26,87.03,1.48, -.24,101.4,2.21,61]
];
function faceCamera(offset=0,rise=.08,zoom=1){
  return [V(offset,119.35+6.88*zoom,2.21+rise),V(.04,119.35,1.81),54];
}
// A short insert during patrol and a longer tracking shot for manual inspection.
// Leave the axis in frame so rotation around it is visible.
function contactCamera(s,aspect){
  const [x,y,z]=cutterPoint(s)
  const weight=aspect<1?.16:.19
  return [V((aspect<1?.08:.65)+x*.22,y+(aspect<1?6.16:6.55),2.45+(z-2.21)*.15),V(x*weight,y,2.21+(z-2.21)*weight),49]
}
function drive(t){
  if(t>=57.5&&t<65){
    const f=T.MathUtils.smootherstep(t,57.5,65);
    return faceCamera(-1.65+f*2.68,.13+.48*Math.sin(f*PI),1.04-.10*f);
  }
  let j=1;
  while(j<route.length-1&&route[j][0]<t)j++;
  const a=route[j-1],b=route[j],prev=route[Math.max(j-2,0)],next=route[Math.min(j+1,route.length-1)];
  const h=b[0]-a[0],u=clamp((t-a[0])/h,0,1),v=1-u;
  // Rate-limited Hermite tangents keep a continuous velocity and stop overshoot at the walls.
  const vals=a.map((x,i)=>{
    const d=(b[i]-x)/h,dp=(x-prev[i])/(a[0]-prev[0]||1),dn=(next[i]-b[i])/(next[0]-b[0]||1);
    const m=p=>p*d>0?2*d*p/(d+p):0;
    return x+(b[i]-x)*u*u*(3-2*u)+h*u*v*(v*m(dp)-u*m(dn));
  });
  return [V(...vals.slice(1)),V(...vals.slice(4)),vals[7]];
}
function surface(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  return [tex,c.getContext('2d')];
}
function haloTexture(){
  const [tex,g]=surface(128,128),d=g.createRadialGradient(64,64,0,64,64,64);
  for(const [s,v] of [[0,1],[.09,.48],[.3,.19],[.69,.046],[1,0]])d.addColorStop(s,'rgba(255,255,255,'+v+')');
  g.fillStyle=d;g.fillRect(0,0,128,128);return tex;
}
function screen(parent,w,h,x,y,z){
  const [map,ctx]=surface(512,192);
  const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}));
  o.position.copy(V(x,y,z));o.rotation.y=PI/2;parent.add(o);
  return (title,val,bad=false)=>{
    ctx.fillStyle='#031619';ctx.fillRect(0,0,512,192);
    ctx.fillStyle=bad?'#ffc170':'#6ffff2';ctx.textAlign='center';
    if(h<.085){
      ctx.font='bold 82px Consolas';ctx.fillText(title+'  '+val,256,124,465);map.needsUpdate=true;return;
    }
    ctx.font='bold 48px Consolas';ctx.fillText(title,256,60);
    ctx.font='bold 78px Consolas';ctx.fillText(val,256,156,485);map.needsUpdate=true;
  };
}
export async function createWorld({canvas,config,onSelect,onManual,onProgress=()=>{},onStation=()=>{}}){
  const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<920;
  const renderer=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance',alpha:false});
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.16;
  // Stationary luminaires and instruments use the BVH contact and shadow atlas.
  const camera=new T.PerspectiveCamera(53,1,.035,155),scene=new T.Scene();
  scene.background=new T.Color(0x0d1e2b);scene.fog=new T.FogExp2(0x0d1e2b,.028);
  const manager=new T.LoadingManager(),loader=new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const load=(path,i)=>loader.loadAsync(path,e=>{progress[i]=e.loaded/(e.total||100000000);onProgress(.06+progress[0]*.33+progress[1]*.16+progress[2]*.21)});
  const progress=[0,0,0],tloader=new T.TextureLoader();
  const map=(s,srgb)=>tloader.loadAsync('./assets/env/'+s+'.png').then(t=>{t.channel=1;t.flipY=false;if(srgb)t.colorSpace=T.SRGBColorSpace;return t}).catch(()=>null);
  const [env,mods,units,indirect,occlusion,tbm]=await Promise.all([load('./assets/env/mine.glb',0),load('./assets/equip/modules.glb',1),
    fetch('./assets/equip/layout.json').then(r=>r.json()),map('indirect',true),map('ao',false),load('./assets/shield/tbm.glb',2)]);
  onProgress(.82);
  const mats=new Map(),water=[];
  env.scene.traverse(o=>{
    if(!o.isMesh)return;
    if(o.geometry.attributes.uv1&&indirect&&occlusion){
      const old=o.material;
      if(!mats.has(old)){
        const nm=old.clone();nm.lightMap=indirect;nm.aoMap=occlusion;nm.aoMapIntensity=.85;nm.lightMapIntensity=1.30;
        nm.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          #ifdef USE_AOMAP
          reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, .77);
          reflectedLight.directSpecular *= mix(1.0, ambientOcclusion, .82);
          #endif`);
        };
        mats.set(old,nm);
      }
      o.material=mats.get(old);
    }
    const m=o.material;
    if(m.name==='ENV_StandingWater'){m.color.set(0x384654);m.roughness=.31;m.metalness=.05;water.push(o)}
    if(m.map)m.map.anisotropy=8;
    o.receiveShadow=true;o.castShadow=false;
    o.geometry.computeBoundingSphere();
  });
  scene.add(env.scene);
  const halo=haloTexture(),items=[],click=[],targets=new Map(),screens=[];
  function glow(obj,p,color,w,h,opacity) {
    const mat=new T.SpriteMaterial({map:halo,opacity,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
    const s=new T.Sprite(mat);s.position.copy(p);s.scale.set(w,h,1);obj.add(s);return s;
  }
  function part(key) {
    const src=mods.scene.getObjectByName(key);if(!src)throw Error('缺少设备 '+key);
    const obj=src.clone();
    obj.traverse(m=>{
      if(m.isMesh){
        m.castShadow=false;m.receiveShadow=true;
        if(m.material.map)m.material.map.anisotropy=4;
        
      }
    });
    return obj;
  }
  const leds=new Map();
  for(const u of units){
    if(u.key==='Lamp'&&u.p[1]>=111)continue;
    const o=part(u.key),[x,s,h]=u.p;
    o.position.copy(V(x,s,h));o.rotation.set(0,u.yaw,-(u.pitch||0),'YXZ');scene.add(o);
    items.push({o,key:u.key,s});
    if(u.id){
      o.traverse(k=>{if(k.isMesh){click.push(k);k.userData.uid=u.id}});
      targets.set(u.id,o);
    }
    if(u.key==='Lamp'){
      glow(o,V(0,0,-.386),0xc4e3ff,1.84,1.04,.29);
    }
    if(u.key.startsWith('Pickup')){
      o.traverse(n=>{
        if(n.isMesh&&n.material.name==='polymer'){
          n.material=n.material.clone();n.material.color.multiplyScalar(.83)
        }
        if(n.isMesh&&n.material.name==='lemon'){
          n.material=n.material.clone();n.material.color.setRGB(.50,.87,.012)
        }
        if(n.isMesh&&n.material.name==='pulse'){
          n.material=n.material.clone();
          leds.set(u.id,n.material);
        }
      });
      screens.push({id:u.id});
    }
    if(u.key==='Station')screens.push({id:u.id,w:screen(o,.543,.203,.394,0,.077)});
    if(['Gas','Wind','Roof','Dust'].includes(u.key))screens.push({id:u.id,w:screen(o,.256,.096,.118,0,.034)});
  }
  const lights=[];
  function point(c,power,d){
    const o=new T.PointLight(c,power,d,2);scene.add(o);return o;
  }
  scene.add(new T.HemisphereLight(0xbad1df,0xab9077,.42));
  for(let i=0;i<10;i++)lights.push(point(0xdceaff,23,10.8));
  const torch=new T.SpotLight(0xfff4df,13,14,PI*.199,.77,1.65);
  scene.add(torch,torch.target);
  const machine=installShield({T,scene,renderer,model:tbm.scene,click,V,glow,mobile});
  const labels=mountLabels(targets,onSelect),wall=wallSource(scene,canvas);
  // A single reflected view shared by the wet floor. Geometry occludes the reflection everywhere outside puddles.
  const mirror=new Reflector(new T.PlaneGeometry(5.4,119.9),{color:0x98aab3,textureWidth:600,textureHeight:336,clipBias:.00005,multisample:0});
  mirror.material.transparent=true;mirror.material.opacity=.63;mirror.renderOrder=1;
  mirror.position.copy(V(0,60,-.011));mirror.rotation.x=-PI/2;
  if(!mobile)scene.add(mirror);
  const section=makeSection(config,onSelect,tbm.scene);
  onProgress(.94);
  let width=0,height=0,scale=1;
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||width===w&&height===h)return;
    width=w;height=h;camera.aspect=w/h;
    renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.45:2,(mobile?1280:2560)/w)*scale);
    renderer.setSize(w,h,false);camera.updateProjectionMatrix();
  }
  resize();
  let state={},yaw=0,pitch=0,walking=new T.Vector3(),drag=null,focus=null,manual=false;
  let orbit=null;
  const keys=new Set(),ray=new T.Raycaster(),pointer=new T.Vector2();
  function lookAt(p,q,fov){
    camera.position.copy(p);camera.lookAt(q);camera.fov=fov;camera.updateProjectionMatrix();
  }
  lookAt(...drive(0));
  const enter=()=>{
    if(!manual||focus){
      if(-camera.position.z>119){lookAt(...drive(55));orbit=null}
      
      const e=new T.Euler().setFromQuaternion(camera.quaternion,'YXZ');
      yaw=e.y;pitch=e.x;
      walking.copy(camera.position);focus=null;manual=true;
      onManual();
    }
  };
  function move(dx,ds){
    const q=walking.clone();
    q.x+=Math.cos(yaw)*dx-Math.sin(yaw)*ds;
    q.z-=Math.sin(yaw)*dx+Math.cos(yaw)*ds;
    q.x=clamp(q.x,-1.82,1.95);q.z=clamp(q.z,-109.92,-1.2);
    walking.copy(q);
  }
  function pick(e,select=false) {
    const b=canvas.getBoundingClientRect();
    pointer.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);
    if(state.cutaway)return section.pick(pointer,select);
    ray.setFromCamera(pointer,camera);ray.far=32;
    if(!state.selected&&wall.hit(ray)){if(select)onSelect('wall');return true}
    const hit=ray.intersectObjects(click.filter(o=>o.parent.visible),false)[0];
    if(hit&&select)onSelect(hit.object.userData.uid);
    return !!hit;
  }
  function rotateView(x,y){
    if(state.cutaway){section.rotate(x,y);return}
    if(orbit){orbit[0]=clamp(orbit[0]+x*.008,-1.94,1.94);orbit[1]=clamp(orbit[1]+y*.006,-1.43,1.61);return}
    enter();yaw-=x*.0044;pitch=clamp(pitch-y*.004,-1.38,1.38);
  }
  const zoom=attachZoom(canvas,{
    onTap:e=>pick(e,true),
    onDrag(x,y,scale){
      if(state.selected&&!state.cutaway&&scale>1)return true;
      rotateView(x/scale,y/scale);
      return false;
    }
  });
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'||e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,sum:0};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch')return;
    if(!drag){canvas.style.cursor=pick(e)?'pointer':'grab';return}
    let x=e.clientX-drag.x,y=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;drag.sum+=Math.abs(x)+Math.abs(y);
    if(drag.sum<4)return;
    canvas.style.cursor='grabbing';
    rotateView(x,y);
  });
  canvas.addEventListener('pointerup',e=>{
    if(e.pointerType==='touch')return;
    if(drag&&drag.sum<4)pick(e,true);drag=null;canvas.style.cursor='grab';
  });
  canvas.addEventListener('pointercancel',()=>drag=null);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();if(state.cutaway){section.zoom(e.deltaY);return}
    if(orbit){orbit[2]=clamp(orbit[2]+e.deltaY*.00066,.42,1.16);return}
    enter();move(0,clamp(-e.deltaY*.009,-1.2,1.2));
  },{passive:false});
  addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea,select,[contenteditable=true],#wave')||state.cutaway||e.ctrlKey||e.metaKey||e.altKey)return;
    if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
      if(orbit){e.preventDefault();return}
      enter();keys.add(e.code);e.preventDefault();
    }
    if(e.code.startsWith('Shift'))keys.add('shift');
  });
  addEventListener('keyup',e=>keys.delete(e.code.startsWith('Shift')?'shift':e.code));
  addEventListener('blur',()=>{keys.clear();drag=null});
  let lastScreen=-1,lastReport=-1;
  const fwd=new T.Vector3();
  function frame(q){
    state=q;
    const {time:t,tour,sample:s={},cutaway,event,headlamp,playing}=q;
    const dt=clamp(q.dt||1/60,.001,.075);
    resize();
    if(cutaway){
      labels.hide();wall.hide(); section.render(renderer,t,event,q.selected,(q.atShot??s).offline||[],camera.aspect,q.guided,s,zoom,q.atShot);
      mix(t,s,94,0,playing,event);return;
    }
    const track=q.driving&&(q.selected==='wall'||(tour&&((t>=37.8&&t<42.1)||(t>=52&&t<54.2))));
    if(track){manual=false;focus=null;orbit=null;lookAt(...contactCamera(s,camera.aspect))}
    else if(tour){manual=false;focus=null;orbit=null;lookAt(...drive(t))}
    else if(orbit)lookAt(...faceCamera(...orbit))
    else if(focus){
      const k=1-Math.exp(-dt*6.8);
      const [p,target,fov]=focus;
      camera.position.lerp(p,k);
      const aim=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(p,target,UP));
      camera.quaternion.slerp(aim,k);camera.fov=T.MathUtils.lerp(camera.fov,fov,k);camera.updateProjectionMatrix();
      if(camera.position.distanceTo(p)<.01){lookAt(...focus);focus=null;manual=false}
    }else if(manual){
      const speed=dt*(keys.has('shift')?5:2.25),down=(a,b)=>Number(keys.has(a)||keys.has(b));
      if(keys.size)move((down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'))*speed,(down('KeyW','ArrowUp')-down('KeyS','ArrowDown'))*speed);
      walking.y=T.MathUtils.lerp(walking.y,1.68,1-Math.exp(-dt*4));
      camera.position.copy(walking);camera.rotation.set(pitch,yaw,0,'YXZ');camera.fov=58;camera.updateProjectionMatrix();
    }

    const station=-camera.position.z;
    const front=station>=119.9;
    machine.update(s,station,front);
    if(Math.abs(lastReport-station)>.06){onStation(front?119.35+(s.advanceMm||0)/1000:station);lastReport=station}
    for(const {o,s:y} of items)o.visible=Math.abs(station-y)<43;
    const first=clamp(Math.floor(station/6)-4,0,10);
    lights.forEach((l,i)=>{
      const y=3+6*(first+i);
      l.position.copy(V(0,y,4.04));
      l.intensity=(y>=111?0:y>=99?12.5:19.5)*(1-T.MathUtils.smootherstep(Math.abs(station-y),20,27));
    });
    torch.position.copy(camera.position);camera.getWorldDirection(fwd);torch.target.position.copy(camera.position).add(fwd);
    const distanceToWall=Math.max(.3,Math.min(2.56-Math.abs(camera.position.x),4.60-camera.position.y));
    torch.intensity=headlamp?Math.min(5.8,1.68*distanceToWall**1.78)*clamp(1-fwd.y*.82,.2,1):0;
    if(lastScreen!==Math.floor(t*5)){
      lastScreen=Math.floor(t*5);
      for(const {id,w} of screens){
        const offline=s.offline?.includes(id);
        if(id.startsWith('AC'))w(id+'  /  24 bit',id==='AC-01'&&s.offline?.length?'06 / 09':'09 / 09');
        else if(id.startsWith('MS')){
          const m=leds.get(id);
          if(m){m.color.set(offline?0xff6d28:0x26ffc8);m.emissive.copy(m.color);m.emissiveIntensity=offline?.29:.52}
        }
        else if(id.startsWith('CH4'))w('CH4',(s.ch4||0).toFixed(2)+' %');
        else if(id.startsWith('DUST'))w('PM',(s.dust||0).toFixed(1)+' mg/m³');
        else if(id.startsWith('WIND'))w('WS',(s.wind||0).toFixed(2)+' m/s');
        else w('DZ',(s.separation||0).toFixed(2)+' mm');
      }
    }
    // Centre the tour in the clear space above the timeline. Keep the full
    // drawing buffer so a clean view or a drag never needs a new frame target.
    const wide=!q.clean&&document.body.classList.contains('wide');
    const base=clamp(camera.aspect/.99,.62,1)*(wide?clamp(camera.aspect/1.64,.75,.945):1);
    zoom.project(camera,width,height,base,0,wide?.046:0);
    camera.updateMatrixWorld();
    const showSource=q.driving?front:!front;
    if(!showSource)wall.hide();
    if((showSource&&wall.update(q,camera))||front)labels.hide();
    else labels.update(camera,q,width,height);
    mix(t,s,station,Math.sin(camera.rotation.y),playing,event);
    renderer.render(scene,camera);
  }
  function fly(p,q,fov=48){
    zoom.reset();
    const rearward=camera.position.z<-119;
    manual=false;orbit=null;keys.clear();
    if(rearward||Math.abs(p.z-camera.position.z)>10||matchMedia('(prefers-reduced-motion: reduce)').matches){
      lookAt(p,q,fov);focus=null;
    }else focus=[p,q,fov];
  }
  function home(){fly(...drive(0))}
  function look(id,view='face'){
    if(id==='wall'){
      // The first frame of drive focus uses the current interpolated cutter pose.
      if(document.documentElement.dataset.scenario==='drive'){
        zoom.reset();keys.clear();manual=false;focus=null;orbit=null;return;
      }
      const [x,y,z]=view;
      zoom.reset();keys.clear();manual=false;focus=null;orbit=null;
      lookAt(V(Math.sign(x)*.44,y-2.16,1.57),V(x,y,z),57);
      return;
    }
    if(id==='TBM-01'){
      if(view==='rear'){fly(V(-.19,104.9,1.57),V(.06,111.34,1.54),60);return}
      zoom.reset();keys.clear();manual=false;focus=null;orbit=[-.58,.23,1.03];lookAt(...faceCamera(...orbit));return
    }
    const o=targets.get(id);if(!o)return;
    const x=o.position.x,s=-o.position.z,z=o.position.y,sign=Math.sign(x);
    const top=z>3;
    if(id.startsWith('MS')){
      if(top)fly(V(.43,s-.49,3.53),V(.7,s+.08,4.32),35);
      else fly(V(x-sign*.677,s+.235*sign,z+.098),V(x-sign*.102,s,z-.078),46);
      return
    }
    const pos=V(x-sign*(id.startsWith('AC')?1.94:1.18),s+.36*sign,z>2.5?2.05:1.61);
    fly(pos,V(x-sign*.14,s,z+.045),id.startsWith('AC')?47:49);
  }
  await renderer.compileAsync(scene,camera);
  onProgress(1);
  return {update:frame,home,hasWall:true,resetZoom:zoom.reset,focus:look,stopFocus(){const s=clamp(-camera.position.z-1,2,107);fly(V(.18,s,1.68),V(0,s+5,1.45),55)},resize,
    info:()=>({draws:renderer.info.render.calls,triangles:renderer.info.render.triangles})};
}
