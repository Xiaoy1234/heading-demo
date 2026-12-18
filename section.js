import * as T from 'three';
import {placeShield} from './shield.js?v=466a9380f3';
const V=([x,y,z])=>new T.Vector3(x,z,-y);
const mat=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,toneMapped:false});
function label(str,color,width) {
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=82;
  const c=canvas.getContext('2d');c.font='600 48px "Microsoft YaHei",sans-serif';c.fillStyle='rgba(6,23,33,.90)';
  const w=Math.min(c.measureText(str).width+42,382);c.fillRect(192-w/2,3,w,77);
  c.fillStyle=color;c.textAlign='center';c.fillText(str,192,59,360);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const o=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false,toneMapped:false}));
  o.scale.set(width,width*82/384,1);o.renderOrder=10;return o;
}
export function makeSection(config,onSelect,shield){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.1,300);
  scene.background=new T.Color(0x081522);
  const machine=shield.clone(),head=machine.getObjectByName('Disc');
  const machineParts=[];
  machine.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=false;machineParts.push(o)}else if(o.isSprite)o.visible=false});
  scene.add(machine);
  const heading=label('TBM-01','#ffdb9b',7.9);heading.position.copy(V([0,115.5,6.6]));scene.add(heading);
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
    const tag=label(y+' m','#a4c4d6',6.6);tag.position.copy(V([3,y,-1.24]));scene.add(tag);
  }
  scene.add(new T.HemisphereLight(0xfffaf0,0xa2b8b6,2.15));
  for(const st of config.stations){
    const p=V(st.pos),q=V(st.mouth);
    line(p,q,0x81d5d4,.73,.069);ball(q,.18,0xffb551);
    const o=ball(p,.38,0x38eddb),tag=label(st.id,'#8ef6ef',6.77);
    tag.position.copy(p).add(new T.Vector3(0,1.26,0));scene.add(tag);
    const l=line(p,p.clone().addScalar(.2),0xffbc68,.38,.034);
    const waveRing=new T.Mesh(new T.RingGeometry(.83,1,36),mat(0xffbf56,.8));
    waveRing.renderOrder=3;waveRing.material.depthTest=false;scene.add(waveRing);
    o.userData={st,tag,l,waveRing};pins.push(o);
  }
  const source=ball(new T.Vector3(),.31,0xffb02e),tag=label('壁面震源','#ffcf83',8.8);
  const refRing=new T.Mesh(new T.RingGeometry(.74,.88,48),mat(0xffb948,.94));
  refRing.material.side=T.DoubleSide;refRing.material.depthTest=false;refRing.renderOrder=5;scene.add(refRing);
  const estimate=ball(new T.Vector3(),.15,0xe0c2ff);
  estimate.material.depthTest=false;estimate.renderOrder=6;
  const error=new T.Mesh(new T.SphereGeometry(1,22,12),new T.MeshBasicMaterial({color:0xcfacff,wireframe:true,transparent:true,opacity:.55}));
  scene.add(tag,error);
  const waves=[1,2].map(i=>{const w=new T.Mesh(sphere,mat(i===1?0xffb257:0x60bbf1,.12));scene.add(w);return w});
  let angle=1.20,elev=.405,dist=69;
  function render(renderer,t,ev,sel,offline,aspect,guided,s,zoom){
    placeShield(machine,head,s);
    const passage=guided?T.MathUtils.smootherstep(t,65,67.7):1;
    const az=angle-(1-passage)*.9;
    const both=document.body.classList.contains('wide')&&!document.body.matches('.spacious,.clean');
    const r=dist*Math.max(1,(both?2.12:1.65)/aspect)*(.77+.23*passage);
    camera.position.copy(target).add(new T.Vector3(Math.sin(az)*Math.cos(elev),Math.sin(elev),Math.cos(az)*Math.cos(elev)).multiplyScalar(r));
    camera.aspect=aspect;camera.lookAt(target);
    zoom.project(camera,1000*aspect,1000,1,both||aspect<1?0:.049,aspect<1?0:.062);
    // Start the wavefronts and travel paths at the known wall excitation.
    // The independently solved position may fall on either side of the wall.
    source.visible=tag.visible=refRing.visible=Boolean(ev?.wall);
    estimate.visible=Boolean(ev?.pos);error.visible=!!ev?.sigma&&estimate.visible;
    if(source.visible){
      const p=V(ev.wall);source.position.copy(p);tag.position.copy(p);tag.position.y+=2.05;
      refRing.position.copy(p);refRing.rotation.y=-Math.sign(ev.wall[0])*Math.PI/2;
      if(estimate.visible)estimate.position.copy(V(ev.pos));
      if(error.visible){
        error.position.copy(estimate.position);
        error.scale.set(...[ev.sigma[0],ev.sigma[2],ev.sigma[1]].map(a=>Math.max(.05,a)));
      }
    }
    // 100x slow motion. Even the most distant S arrival is inside this
    // 28 ms window, which fits between consecutive playback events.
    const elapsed=(Math.max(0,t-(ev?.wallTime||0))%2.8)/100;
    const fraction=elapsed/.028;
    for(const o of pins){
      const {st,l}=o.userData,id=st.id;
      const off=offline.includes(id),selected=sel===id;
      o.scale.setScalar(selected?.57:.37);o.material.color.set(off?0xb37959:selected?0xffffff:0x35f7d0);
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
  return {render,rotate(dx,dy){angle-=dx*.007;elev=T.MathUtils.clamp(elev+dy*.005,-.12,1.36)},
    zoom(d){dist=T.MathUtils.clamp(dist+d*.032,28,106)},
    pick(pt,click){ray.setFromCamera(pt,camera);
      if(source.visible&&ray.intersectObjects([source,refRing,tag],false).length){
        if(click)onSelect('wall');return true;
      }
      const h=ray.intersectObjects(pins,false)[0];if(h&&click)onSelect(h.object.userData.st.id);if(h)return true;const machineHit=ray.intersectObjects(machineParts,false)[0];if(machineHit&&click)onSelect('TBM-01');return !!machineHit}};
}
