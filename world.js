import {MeshoptDecoder} from './vendor/meshopt_decoder.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {mix} from './audio.js';
import {makeSection} from './section.js';
const V=(x,y,z)=>new T.Vector3(x,z,-y), UP=new T.Vector3(0,1,0);
const clamp=T.MathUtils.clamp, PI=Math.PI;
const route=[
 [0, 1.18,106.96,1.43, -.26,114.55,1.05,50],
 [6, .66,107.75,1.62, -.25,114.7,1.23,53],
 [12, .58,103.7,1.48, -.87,108.2,1.34,55],
 [17, -.41,103.48,1.62, -2.28,104.88,1.42,49],
 [22, -.91,104.38,1.56, -2.41,104.69,1.48,44],
 [26, -1.1,105.49,1.46, -2.48,105.94,1.51,43],
 [31, .05,106.62,1.56, .46,111.78,1.22,58],
 [37, 1.50,110.58,1.56, .15,114.23,1.26,56],
 [42, 1.91,113.27,1.45, .44,115.14,1.33,60],
 [47, 1.94,116.84,1.74, .24,118.57,1.24,56],
 [53, 1.51,118.05,1.79, .04,119.18,1.24,47],
 [58, 1.94,116.68,1.87, .13,119.55,1.37,56],
 [64, 1.93,113.3,1.84, .1,118.63,1.46,57],
 [90, 1.16,106.94,1.45, -.32,114.7,1.12,50]
];
function drive(t){
  let j=1;
  while(j<route.length-1&&route[j][0]<t)j++;
  const a=route[j-1],b=route[j],s=clamp((t-a[0])/(b[0]-a[0]),0,1);
  const vals=a.map((x,i)=>T.MathUtils.lerp(x,b[i],s*s*(3-2*s)));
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
    ctx.font='bold 48px Consolas';ctx.fillText(title,256,60);
    ctx.font='bold 78px Consolas';ctx.fillText(val,256,156,485);map.needsUpdate=true;
  };
}
function dust(scene,texture){
  let seed=319;const r=()=>((seed=seed*16807%2147483647)/2147483647);
  const n=2200,p=new Float32Array(n*3),o=Float32Array.from(p,()=>r());
  const g=new T.BufferGeometry(),a=new T.BufferAttribute(p,3);g.setAttribute('position',a);
  const m=new T.PointsMaterial({size:.058,map:texture,opacity:.29,transparent:true,depthWrite:false,color:0xb3c5c7,blending:T.AdditiveBlending});
  const cloud=new T.Points(g,m);cloud.frustumCulled=false;scene.add(cloud);
  const sprays=[];
  for(let j=0;j<32;j++){
    const q=new T.Sprite(new T.SpriteMaterial({color:0xa6b4bd,map:texture,transparent:true,depthWrite:false,opacity:0}));
    scene.add(q);sprays.push(q);
  }
  const chips=new T.InstancedMesh(new T.DodecahedronGeometry(.025,0),new T.MeshStandardMaterial({color:0x2b2926,roughness:.89}),128);
  chips.frustumCulled=false;scene.add(chips);
  const pos=new T.Object3D();
  return (t,load,s)=>{
    for(let i=0;i<n;i++){
      const j=i*3,f=i<680&&load>.1&&s>108,tt=(t*(.72+o[j+2])+o[j+1])%1;
      p[j]=f?(o[j]-.5)*(.8+2*tt):(o[j]-.5)*5.08+.16*Math.sin(j+t*.27);
      p[j+1]=f?1.4+tt*(o[j+2]*1.3-1.68):.05+((o[j+1]+.99999-t*.006+1)%1)*3.33;
      p[j+2]=f?-119.5+tt*1.56:-119+((o[j+2]*120+119+t*.104)%120);
    }
    a.needsUpdate=true;
    sprays.forEach((q,i)=>{
      const tt=(t*(.34+o[i]*.3)+o[i+1])%1;
      q.position.set((o[i+2]-.5)*(1+tt*2),1.21+tt*(o[i+3]-.31)*1.73,-119.58+tt*1.8);
      q.scale.setScalar(.83+tt*3.06);q.material.opacity=load*.112*Math.sin(tt*PI);q.visible=load>.01;
    });
    chips.visible=load>.1;
    if(chips.visible){
      for(let i=0;i<128;i++){
        const u=(o[i]+t*1.46)%1;
        pos.position.set((o[i+1]-.5)*(.78+2*u),Math.max(.014,1.16+.5*o[i+2]+.6*u-2.62*u*u),-119.7+u*(.5+o[i+7]));
        pos.rotation.set(7*u,i+u*4,6*u);pos.scale.set(.55+o[i+3],.28+o[i+4]*.6,.45+o[i+6]*.45).multiplyScalar(load*.78);pos.updateMatrix();chips.setMatrixAt(i,pos.matrix);
      }chips.instanceMatrix.needsUpdate=true;
    }
  };
}
export async function createWorld({canvas,config,onSelect,onManual,onProgress=()=>{},onStation=()=>{}}){
  const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<920;
  const renderer=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance',alpha:false});
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.16;
  renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const camera=new T.PerspectiveCamera(53,1,.035,155),scene=new T.Scene();
  scene.background=new T.Color(0x091116);scene.fog=new T.FogExp2(0x132029,.031);
  const manager=new T.LoadingManager(),loader=new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const load=(path,i)=>loader.loadAsync(path,e=>{progress[i]=e.loaded/(e.total||100000000);onProgress(.06+progress[0]*.52+progress[1]*.21)});
  const progress=[0,0],tloader=new T.TextureLoader();
  const map=(s,srgb)=>tloader.loadAsync('./assets/env/'+s+'.png').then(t=>{t.channel=1;t.flipY=false;if(srgb)t.colorSpace=T.SRGBColorSpace;return t}).catch(()=>null);
  const [env,mods,units,indirect,occlusion]=await Promise.all([load('./assets/env/mine.glb',0),load('./assets/equip/modules.glb',1),
    fetch('./assets/equip/layout.json').then(r=>r.json()),map('indirect',true),map('ao',false)]);
  onProgress(.82);
  const mats=new Map(),water=[];
  env.scene.traverse(o=>{
    if(!o.isMesh)return;
    if(o.geometry.attributes.uv1&&indirect&&occlusion){
      const old=o.material;
      if(!mats.has(old)){
        const nm=old.clone();nm.lightMap=indirect;nm.aoMap=occlusion;nm.aoMapIntensity=.88;nm.lightMapIntensity=.75;mats.set(old,nm);
      }
      o.material=mats.get(old);
    }
    const m=o.material;
    if(m.name==='ENV_StandingWater')water.push(o);
    if(m.name==='ENV_WovenMesh'){m.alphaToCoverage=true;m.side=T.DoubleSide}
    if(m.name==='ENV_CrushedShale'){m.roughness=.63}
    if(m.map)m.map.anisotropy=8;
    o.receiveShadow=true;o.castShadow=/Bolt|Tendon|Spoil/i.test(o.name);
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
        m.castShadow=m.receiveShadow=true;
        if(m.material.map)m.material.map.anisotropy=4;
        if(m.material.name==='canvas')m.material.side=T.DoubleSide;
      }
    });
    return obj;
  }
  let boom,cutter,body;
  for(const u of units){
    const o=part(u.key),[x,s,h]=u.p;
    o.position.copy(V(x,s,h));o.rotation.set(0,u.yaw,-(u.pitch||0),'YXZ');scene.add(o);
    items.push({o,key:u.key,s});
    if(u.id){
      o.traverse(k=>{if(k.isMesh){click.push(k);k.userData.uid=u.id}});
      targets.set(u.id,o);
    }
    if(u.key==='RH_body'){
      body=o;boom=part('RH_boom');cutter=part('RH_cutter');
      boom.position.copy(V(0,1.6,1));cutter.position.copy(V(0,2.25,0));
      body.add(boom);boom.add(cutter);
      boom.traverse(k=>{if(k.isMesh){k.userData.uid=u.id;click.push(k)}});
      for(const side of [-1,1]){
        glow(o,V(side*1.16,-1.06,2.05),0xc6e5ff,1.48,.71,.38);
        glow(o,V(side*1.16,-2.27,1.22),0xff491c,1.12,.76,.54);
        glow(o,V(side*.81,-2.48,1),0xff3306,.66,.6,.44);
      }
    }
    if(u.key==='Lamp'){
      glow(o,V(0,0,-.394),0xc4e3ff,1.84,1.04,.29);
    }
    if(u.key==='Pickup'){
      const w=screen(o,.312,.065,.081,0,.273);w(u.id,'3C');
      screens.push({id:u.id,w});
    }
    if(u.key==='Station')screens.push({id:u.id,w:screen(o,.543,.203,.394,0,.077)});
    if(['Gas','Wind','Roof','Dust'].includes(u.key))screens.push({id:u.id,w:screen(o,.256,.096,.118,0,.034)});
  }
  const lights=[];
  function point(c,power,d){
    const o=new T.PointLight(c,power,d,2);scene.add(o);return o;
  }
  scene.add(new T.HemisphereLight(0xbad1df,0x988066,.39));
  for(let i=0;i<6;i++)lights.push(point(0xd1e4ff,18,10));
  const work=point(0xffdbad,9.1,6);work.position.copy(V(.54,118.31,2.39));
  const rear=point(0xfbdcb1,8,6);rear.position.copy(V(-.9,110.64,2.39));
  const torch=new T.SpotLight(0xfff4df,13,14,PI*.199,.77,1.65);
  scene.add(torch,torch.target);
  const key=new T.SpotLight(0xcedfff,41,13,PI*.32,.78,2);
  key.position.copy(V(.11,110,3.19));key.target.position.copy(V(0,114.2,0));
  key.castShadow=true;key.shadow.mapSize.set(1536,1536);key.shadow.camera.near=.22;key.shadow.normalBias=.011;key.shadow.bias=-.00022;
  scene.add(key,key.target);
  const fx=dust(scene,halo);
  // A single reflected view shared by the wet floor. Geometry occludes the reflection everywhere outside puddles.
  const mirror=new Reflector(new T.PlaneGeometry(5.4,119.9),{color:0x686e74,textureWidth:600,textureHeight:336,clipBias:.00005,multisample:0});
  mirror.position.copy(V(0,60,-.023));mirror.rotation.x=-PI/2;
  if(!mobile)scene.add(mirror);
  const section=makeSection(config,onSelect,body);
  const drips=[];
  for(const [x,y] of [[1.75,110.7],[-1.8,106.7],[-.34,103.4],[1.64,99.1],[-1.68,95.2],[.23,88.9],[-1.34,79.3],[1.7,64]]){
    const fall=new T.Mesh(new T.SphereGeometry(.0064,9,6),new T.MeshPhongMaterial({color:0xaac5ce,specular:0xffffff,transparent:true,opacity:.7}));
    fall.position.copy(V(x,y,3.34));fall.scale.y=2.1;
    const ripple=new T.Mesh(new T.RingGeometry(.965,1,44),new T.MeshBasicMaterial({color:0xb2d9ed,transparent:true,opacity:.4,depthWrite:false}));
    ripple.position.copy(V(x,y,-.021));ripple.rotation.x=-PI/2;
    scene.add(fall,ripple);drips.push({fall,ripple,y});
  }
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
  const keys=new Set(),ray=new T.Raycaster(),pointer=new T.Vector2();
  function lookAt(p,q,fov){
    camera.position.copy(p);camera.lookAt(q);camera.fov=fov;camera.updateProjectionMatrix();
  }
  lookAt(...drive(0));
  const enter=()=>{
    if(!manual||focus){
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
    q.x=clamp(q.x,-1.82,1.95);q.z=clamp(q.z,-118.5,-1.2);
    if(-q.z>110.13&&q.x<1.67&&q.x> -1.65){
      if(-walking.z<=110.15)q.z=-110.13;
      else q.x=walking.x>0?1.69:-1.68;
    }
    walking.copy(q);
  }
  function pick(e,select=false) {
    const b=canvas.getBoundingClientRect();
    pointer.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);
    if(state.cutaway)return section.pick(pointer,select);
    ray.setFromCamera(pointer,camera);ray.far=18;
    const hit=ray.intersectObjects(click.filter(o=>o.parent.visible),false)[0];
    if(hit&&select)onSelect(hit.object.userData.uid);
    return !!hit;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,sum:0};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag){canvas.style.cursor=pick(e)?'pointer':'grab';return}
    let x=e.clientX-drag.x,y=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;drag.sum+=Math.abs(x)+Math.abs(y);
    if(drag.sum<4)return;
    canvas.style.cursor='grabbing';
    if(state.cutaway){section.rotate(x,y);return}
    enter();yaw-=x*.0044;pitch=clamp(pitch-y*.004,-1.38,1.38);
  });
  canvas.addEventListener('pointerup',e=>{
    if(drag&&drag.sum<4)pick(e,true);drag=null;canvas.style.cursor='grab';
  });
  canvas.addEventListener('pointercancel',()=>drag=null);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();if(state.cutaway){section.zoom(e.deltaY);return}
    enter();move(0,clamp(-e.deltaY*.009,-1.2,1.2));
  },{passive:false});
  addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea,select,[contenteditable=true],#wave')||state.cutaway||e.ctrlKey||e.metaKey||e.altKey)return;
    if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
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
      section.render(renderer,t,event,q.selected,s.offline||[],camera.aspect);
      mix(t,s,94,0,playing,event);return;
    }
    if(tour){manual=false;focus=null;lookAt(...drive(t))}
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
    if(Math.abs(lastReport-station)>.06){onStation(station);lastReport=station}
    const load=clamp((s.rpm||0)/36,0,1);
    // Use telemetry's integral rather than a frame counter. Reverse seeking preserves the exact orientation.
    cutter.rotation.z=-(((s.turns||0)+clamp(t-(s.t||0),0,.1)*(s.rpm||0)/60)%1)*PI*2;
    boom.rotation.x=.058+load*.056*Math.sin(t*.69);
    boom.rotation.y=load*.049*Math.cos(t*.46);
    for(const {o,key,s:y} of items){
      o.visible=Math.abs(station-y)<(key==='RH_body'?51:36);
      if(key==='Duct')o.position.y=.0045*Math.sin(2.4*t+y/6);
    }
    const i0=clamp(Math.round((station-3)/6)-2,0,14);
    lights.forEach((l,i)=>{l.position.copy(V(.12,3+6*(i0+i),3.031))});
    torch.position.copy(camera.position);camera.getWorldDirection(fwd);torch.target.position.copy(camera.position).add(fwd);
    torch.intensity=headlamp?(Math.abs(camera.position.x)>.7&&station>113?4.8:focus||q.selected||tour&&t>15&&t<29?3.4:10.5):0;
    if(lastScreen!==Math.floor(t*5)){
      lastScreen=Math.floor(t*5);
      for(const {id,w} of screens){
        const offline=s.offline?.includes(id);
        if(id.startsWith('AC'))w(id+'  /  24 bit',id==='AC-01'&&s.offline?.length?'06 / 09':'09 / 09');
        else if(id.startsWith('MS'))w(id,offline?'LOSS':'3C',offline);
        else if(id.startsWith('CH4'))w('CH4',(s.ch4||0).toFixed(2)+' %');
        else if(id.startsWith('DUST'))w('PM',(s.dust||0).toFixed(1)+' mg/m³');
        else if(id.startsWith('WIND'))w('WS',(s.wind||0).toFixed(2)+' m/s');
        else w('DZ',(s.separation||0).toFixed(2)+' mm');
      }
    }
    for(const {fall,ripple,y} of drips){
      const u=(t+y*.39)%2.68;fall.visible=u<.827;fall.position.y=3.33-4.905*u*u;
      ripple.visible=u>.827&&u<1.65;ripple.scale.setScalar(.018+Math.max(0,u-.827)*.252);
      ripple.material.opacity=Math.max(0,.33*(1.65-u));
    }
    camera.zoom=clamp(camera.aspect/.99,.62,1);camera.updateProjectionMatrix();
    fx(t,load,station);mix(t,s,station,Math.sin(camera.rotation.y),playing,event);
    renderer.render(scene,camera);
  }
  function fly(p,q,fov=48){
    manual=false;keys.clear();
    if(Math.abs(p.z-camera.position.z)>10||-camera.position.z>110||matchMedia('(prefers-reduced-motion: reduce)').matches){
      lookAt(p,q,fov);focus=null;
    }else focus=[p,q,fov];
  }
  function home(){fly(...drive(0))}
  function look(id){
    if(id==='RH-01'){fly(V(1.52,109.42,1.72),V(0,114.34,1.06),56);return}
    const o=targets.get(id);if(!o)return;
    const x=o.position.x,s=-o.position.z,z=o.position.y,sign=Math.sign(x);
    const top=id.startsWith('MS')&&z>3;
    const pos=top?V(.31,s-1.12,1.62):V(x-sign*(id.startsWith('AC')?1.88:1.37),s+.366*sign,z>2.5?1.87:1.61);
    fly(pos,V(x-sign*.14,s,z+.02),46);
  }
  await renderer.compileAsync(scene,camera);
  onProgress(1);
  return {update:frame,home,focus:look,stopFocus(){const s=clamp(-camera.position.z-1,2,107);fly(V(.18,s,1.68),V(0,s+5,1.45),55)},resize,
    info:()=>({draws:renderer.info.render.calls,triangles:renderer.info.render.triangles})};
}

