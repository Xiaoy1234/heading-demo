import * as T from 'three';
import {placeShield} from './shield.js?v=3eb7bfd17b';
const V=([x,y,z])=>new T.Vector3(x,z,-y);
const mat=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,toneMapped:false});
function label(str,color) {
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=82;
  const c=canvas.getContext('2d');c.font='600 48px "Microsoft YaHei",sans-serif';c.fillStyle='rgba(6,23,33,.90)';
  const w=Math.min(c.measureText(str).width+42,382);c.fillRect(192-w/2,3,w,77);
  c.fillStyle=color;c.textAlign='center';c.fillText(str,192,59,360);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  // Crop the transparent margin as well as the ray-cast target.
  map.repeat.x=w/384;map.offset.x=(1-map.repeat.x)/2;
  const o=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false,toneMapped:false}));
  o.name=str;o.renderOrder=10;return o;
}
export function makeSection(config,onSelect,shield){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.1,300);
  scene.background=new T.Color(0x081522);
  const machine=shield.clone(),head=machine.getObjectByName('Disc');
  const machineParts=[];
  machine.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=false;machineParts.push(o)}else if(o.isSprite)o.visible=false});
  scene.add(machine);
  const heading=label('TBM-01','#ffdb9b'),metres=[];scene.add(heading);
  const pins=[],ray=new T.Raycaster(),target=V([0,86,3]);
  const shadow=new T.GridHelper(110,55,0x366873,0x203a47);shadow.position.copy(V([0,84,-6]));scene.add(shadow);
  function line(p,q,c,a,width=.025){
    const d=q.clone().sub(p),o=new T.Mesh(new T.CylinderGeometry(width,width,d.length(),7),mat(c,a));
    o.position.copy(p).lerp(q,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());scene.add(o);return o;
  }
  const sphere=new T.SphereGeometry(1,32,20);
  function ball(p,r,c){
    const o=new T.Mesh(sphere,mat(c));o.position.copy(p);o.scale.setScalar(r);scene.add(o);return o;
  }
  const R=2.57,H=2.06;
  const outline=new T.Shape();
  outline.moveTo(-R,0);outline.lineTo(R,0);outline.lineTo(R,H);
  outline.absarc(0,H,R,0,Math.PI,false);outline.lineTo(-R,0);
  const shape=new T.ExtrudeGeometry(outline,{depth:68,bevelEnabled:false,curveSegments:36});
  const shell=new T.Mesh(shape,new T.MeshPhongMaterial({color:0x6296b9,transparent:true,opacity:.24,side:T.DoubleSide,depthWrite:false}));
  shell.position.z=-120;scene.add(shell);
  const floor=new T.Mesh(new T.BoxGeometry(R*2,.12,68),mat(0x51748a,.68));
  floor.position.copy(V([0,86,-.06]));scene.add(floor);
  const points=outline.getPoints(28).map(p=>new T.Vector3(p.x,p.y,0));
  const ring=new T.BufferGeometry().setFromPoints(points);
  for(let y=52;y<=120;y+=2){
    const instrumented=config.stations.some(st=>st.mouth[1]===y)
    const arc=new T.LineLoop(ring,new T.LineBasicMaterial({color:instrumented?0x7cfff2:0x94c8da,opacity:instrumented?.84:.23,transparent:true}));
    arc.position.z=-y;scene.add(arc);
  }
  for(const [x,z] of [[R,0],[-R,0],[R,H],[-R,H],[0,H+R]])line(V([x,52,z]),V([x,120,z]),0x86acbd,.68);
  for(let y=60;y<=120;y+=20){
    const tag=label(y+' m','#a4c4d6');scene.add(tag);
    metres.push({tag,p:V([3,y,-1.24])});
  }
  scene.add(new T.HemisphereLight(0xfffaf0,0xa2b8b6,2.15));
  for(const st of config.stations){
    const p=V(st.pos),q=V(st.mouth);
    line(p,q,0x81d5d4,.73,.069);ball(q,.18,0xffb551);
    const o=ball(p,.38,0x38eddb),tag=label(st.id,'#8ef6ef');scene.add(tag);
    const l=line(p,p.clone().addScalar(.2),0xffbc68,.38,.034);
    const waveRing=new T.Mesh(new T.RingGeometry(.83,1,36),mat(0xffbf56,.8));
    waveRing.renderOrder=3;waveRing.material.depthTest=false;scene.add(waveRing);
    o.userData={st,tag,l,waveRing};pins.push(o);
  }
  const source=ball(new T.Vector3(),.31,0xffb02e);
  const wallTag=label('壁面震源','#ffcf83'),driveTag=label('刀盘震源','#ffcf83');
  const leader=line(V([0,0,0]),V([0,0,1]),0xffc76c,.91);
  leader.material.depthTest=false;leader.renderOrder=4;
  const refRing=new T.Mesh(new T.RingGeometry(.74,.88,48),mat(0xffb948,.94));
  refRing.material.side=T.DoubleSide;refRing.material.depthTest=false;refRing.renderOrder=5;scene.add(refRing);
  const estimate=ball(new T.Vector3(),.15,0xe0c2ff);
  for(const [i,o] of [source,estimate].entries()){
    // Show the contact even when the cutter or tunnel shell is in front.
    Object.assign(o.material,{depthTest:false,depthWrite:false,transparent:true});
    o.renderOrder=6+i;
  }
  const error=new T.Mesh(new T.SphereGeometry(1,22,12),new T.MeshBasicMaterial({color:0xcfacff,wireframe:true,transparent:true,opacity:.27,depthWrite:false,depthTest:false}));
  scene.add(wallTag,driveTag,error);
  const waves=[1,2].map(i=>{const w=new T.Mesh(sphere,mat(i===1?0xffb257:0x60bbf1,.12));scene.add(w);return w});
  // Keep label sizes legible in CSS pixels, including tall phones. All anchors
  // stay in world coordinates; move only the captions to avoid collisions.
  let tag,angle=0,elev=0,pitchBase=.405,dist=69;
  const stationTags=pins.map(o=>o.userData.tag);
  const mid=V([0,115.5,4.7]),up=new T.Vector3(0,1,0);
  const controls=['waveLegend','unfold','compactTools','zoomControls','wallQuick']
    .map(id=>document.getElementById(id)).filter(Boolean);
  function annotate(canvas,w,h,side,compact,tall){
    const boxes=[];
    const font=compact?11:T.MathUtils.clamp(h/70,11,16);
    if(compact&&controls.length){
      const canvasRect=canvas.getBoundingClientRect();
      for(const control of controls){
        const r=control.getBoundingClientRect();
        if(r.width&&r.height)boxes.push({x:r.x+r.width/2-canvasRect.x,y:r.y+r.height/2-canvasRect.y,a:r.width/2,b:r.height/2});
      }
    }
    const project=p=>{
      const v=p.clone().project(camera);
      return {x:(1+v.x)*w/2,y:(1-v.y)*h/2,z:v.z,
        unit:-p.clone().applyMatrix4(camera.matrixWorldInverse).z*2/(h*camera.projectionMatrix.elements[5])};
    };
    function place(o,p,size,offsets){
      const {x,y,z,unit}=project(p),b=size*82/96,a=size*4*o.material.map.repeat.x;
      o.visible=false;
      if(z < -1||z>1)return;
      for(const [dx,dy] of offsets){
        const cx=T.MathUtils.clamp(x+dx,side+a,w-side-a),cy=y+dy;
        if(cy<b||cy>h-b||Math.abs(cx-x-dx)>a)continue;
        if(boxes.some(r=>Math.abs(cx-r.x)<a+r.a+2&&Math.abs(cy-r.y)<b+r.b+2))continue;
        boxes.push({x:cx,y:cy,a,b});
        o.position.set(cx*2/w-1,1-cy*2/h,z).unproject(camera);
        o.scale.set(2*a*unit,2*b*unit,1);o.visible=true;break;
      }
    }
    if(source.visible){
      const {x,y,unit}=project(source.position);
      const radius=T.MathUtils.clamp(.87/unit,10,18);
      boxes.push({x,y,a:radius,b:radius});
      refRing.scale.setScalar(radius*unit/.88);
      refRing.quaternion.copy(camera.quaternion);
      source.scale.setScalar(4.4*unit);
      if(estimate.visible){
        const p=project(estimate.position);
        estimate.scale.setScalar(3.3*p.unit);
        boxes.push({...p,a:5,b:5});
      }
      const gap=radius+font*2.1;
      const dx=tall?36:0;
      place(tag,source.position,font+1,[[dx,-gap],[0,gap],[50,0],[-50,0],[0,-gap*1.6],[0,gap*1.6]]);
      leader.visible=tag.visible;
      if(tag.visible){
        const delta=tag.position.clone().sub(source.position);
        leader.position.copy(source.position).addScaledVector(delta,.5);
        leader.scale.set(24*unit,delta.length(),24*unit);
        leader.quaternion.setFromUnitVectors(up,delta.normalize());
      }
    }
    for(const o of pins){
      const p=project(o.position);
      o.userData.pixel=p.unit;
      boxes.push({...p,a:4,b:4});
    }
    const d=font+5,l=font*2.8;
    for(const o of pins)place(o.userData.tag,o.position,font,[[0,-d],[0,d],[-l,0],[l,0],[-l,-d],[l,-d],[-l,d],[l,d]]);
    if(tag===wallTag)place(heading,mid,font,[[0,-d]]);
    else heading.visible=false;
    for(const {tag:mark,p} of metres)place(mark,p,font-1,[[0,0],[0,d]]);
  }
  function render(renderer,t,ev,sel,offline,aspect,guided,s,zoom,atShot){
    // A section replays one impulse. Freeze the rotor and chassis at emission;
    // using the present telemetry would move the cutter away from its wavefront.
    const drive=Boolean(ev?.drive),point=ev?.drive??ev?.wall;
    placeShield(machine,head,drive&&atShot?atShot:s);
    const passage=guided?T.MathUtils.smootherstep(t,65,67.7):1;
    const both=document.body.classList.contains('wide')&&!document.body.matches('.spacious,.clean');
    const compact=document.body.classList.contains('compact');
    const h=renderer.domElement?.clientHeight||innerHeight,w=h*aspect;
    const side=both?(document.getElementById('operations')?.getBoundingClientRect().right||w*.19)+9:8;
    const tall=compact&&aspect<1.12;
    // Use the long axis of a portrait screen, leaving room for playback controls.
    const az=angle+(tall?Math.min(.48,.66*aspect):1.20)-(1-passage)*(tall?.045:.9);
    pitchBase=tall?.89:.405;
    const pitch=T.MathUtils.clamp(elev+pitchBase,-.12,1.36);
    const fit=tall?Math.max(105,54/aspect,74*h/Math.max(h*.39,h-177)):Math.max(69,89*h/Math.max(1,w-2*side));
    const r=dist/69*fit*(tall?1:.82+.18*passage);
    camera.position.copy(target).add(new T.Vector3(Math.sin(az)*Math.cos(pitch),Math.sin(pitch),Math.cos(az)*Math.cos(pitch)).multiplyScalar(r));
    camera.aspect=aspect;camera.lookAt(target);
    zoom.project(camera,1000*aspect,1000,1,both||tall?0:.049,tall?.073:compact?0:.062);
    camera.updateMatrixWorld();
    source.visible=refRing.visible=Boolean(point);
    wallTag.visible=driveTag.visible=leader.visible=false;
    tag=drive?driveTag:wallTag;
    estimate.visible=Boolean(ev?.pos);error.visible=!!ev?.sigma&&estimate.visible;
    if(source.visible){
      source.position.copy(V(point));refRing.position.copy(source.position);
      if(estimate.visible)estimate.position.copy(V(ev.pos));
      if(error.visible){
        error.position.copy(estimate.position);
        error.scale.set(...[ev.sigma[0],ev.sigma[2],ev.sigma[1]].map(a=>Math.max(.05,a)));
      }
    }
    annotate(renderer.domElement,w,h,side,compact,tall);
    // The farthest S wave from the face reaches the array later than a
    // wall shot. Fit one complete transit between successive impulses.
    const span=drive?.036:.028,slow=drive?60:100;
    const elapsed=Math.max(0,t-(ev?.driveTime??ev?.wallTime??0))/slow%span;
    const fraction=elapsed/span;
    for(const o of pins){
      const {st,l}=o.userData,id=st.id;
      const off=offline.includes(id),selected=sel===id;
      o.scale.setScalar(Math.max(selected?.57:.37,(selected?4:2.6)*o.userData.pixel));
      o.material.color.set(off?0xb37959:selected?0xffffff:0x35f7d0);
      l.visible=source.visible&&ev.picks.some(k=>k.id===id&&k.enabled&&k.p!==null);
      const ring=o.userData.waveRing;
      ring.visible=false;
      if(l.visible){
        const delta=source.position.clone().sub(o.position);
        const distance=delta.length();
        l.scale.y=distance/l.geometry.parameters.height;
        l.position.copy(o.position).lerp(source.position,.5);l.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
        const pLag=elapsed-distance/config.vp;
        const sLag=elapsed-distance/config.vs;
        const lag=sLag>=0?sLag:pLag;
        if(lag>=0&&lag<.0019){
          ring.visible=true;ring.position.copy(o.position);ring.quaternion.copy(camera.quaternion);
          ring.scale.setScalar(.48+lag*670);
          ring.material.color.set(sLag>=0?0x77bfff:0xffba5f);
          ring.material.opacity=.9*(1-lag/.0019);
        }
        l.material.opacity=selected?.94:pLag>=0?.48:.13;
      }
    }
    waves.forEach((w,i)=>{
      w.visible=source.visible;
      w.position.copy(source.position);w.scale.setScalar(elapsed*(i?config.vs:config.vp));
      w.material.opacity=.17*(1-fraction)**2;
    });
    renderer.render(scene,camera);
  }
  return {render,rotate(dx,dy){angle-=dx*.007;elev=T.MathUtils.clamp(elev+dy*.005,-.12-pitchBase,1.36-pitchBase)},
    zoom(d){dist=T.MathUtils.clamp(dist+d*.032,28,106)},
    pick(pt,click){ray.setFromCamera(pt,camera);
      // The entire target circle and the visible text are touch targets.
      if(source.visible&&(ray.ray.distanceToPoint(source.position)<=refRing.scale.x||
          (tag.visible&&ray.intersectObject(tag,false).length))){
        if(click)onSelect('wall');return true;
      }
      const caption=ray.intersectObjects(stationTags.filter(o=>o.visible),false)[0];
      if(caption){if(click)onSelect(caption.object.name);return true}
      const h=ray.intersectObjects(pins,false)[0];
      if(h){if(click)onSelect(h.object.userData.st.id);return true}
      const machineHit=ray.intersectObjects(machineParts,false)[0];
      if(machineHit&&click)onSelect('TBM-01');
      return !!machineHit;
    }};
}
