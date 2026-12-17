import * as T from 'three';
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
export function makeSection(config,onSelect,body){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.1,300);
  scene.background=new T.Color(0x081522);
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
  const shell=new T.BoxGeometry(5.4,3.6,68);
  function box(geo,pos,c,a){
    const o=new T.Mesh(geo,mat(c,a));o.position.copy(pos);scene.add(o);
    const e=new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color:0x709dac,opacity:.75,transparent:true}));o.add(e);return o;
  }
  box(shell,V([0,86,1.8]),0x5988a2,.17);
  box(new T.BoxGeometry(5.42,.18,68),V([0,86,.05]),0x43687b,.76);
  for(let y=52;y<=120;y+=2){
    const seg=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(5.4,3.6,.033)),new T.LineBasicMaterial({color:0x81afb5,opacity:.25,transparent:true}));
    seg.position.copy(V([0,y,1.8]));scene.add(seg);
  }
  for(let y=60;y<=120;y+=20){
    const tag=label(y===120?'迎头 120 m':y+' m','#a4c4d6',6.6);tag.position.copy(V([3,y,-1.24]));scene.add(tag);
  }
  const unit=body.clone();unit.visible=true;
  unit.traverse(m=>{m.castShadow=false;m.receiveShadow=false;if(m.isSprite)m.visible=false});
  scene.add(unit,new T.HemisphereLight(0xfffaf0,0xa2b8b6,2.15));
  for(const st of config.stations){
    const p=V(st.pos),q=V(st.mouth);
    line(p,q,0x81d5d4,.73,.069);ball(q,.147,0xc3eee9);
    const o=ball(p,.38,0x38eddb),tag=label(st.id,'#8ef6ef',6.77);
    tag.position.copy(p).add(new T.Vector3(0,1.26,0));scene.add(tag);
    const l=line(p,p.clone().addScalar(.2),0xffbc68,.38,.034);
    o.userData={st,tag,l};pins.push(o);
  }
  const source=ball(new T.Vector3(),.52,0xffbf56),tag=label('反演震源','#ffcb7a',8);
  const error=new T.Mesh(new T.SphereGeometry(1,22,12),new T.MeshBasicMaterial({color:0xffb84c,wireframe:true,transparent:true,opacity:.35}));
  scene.add(tag,error);
  const waves=[1,2].map(i=>{const w=new T.Mesh(sphere,mat(i===1?0xffb257:0x60bbf1,.12));scene.add(w);return w});
  let angle=1.20,elev=.405,dist=69;
  function render(renderer,t,ev,sel,offline,aspect){
    const r=dist*Math.max(1,1.65/aspect);
    camera.position.copy(target).add(new T.Vector3(Math.sin(angle)*Math.cos(elev),Math.sin(elev),Math.cos(angle)*Math.cos(elev)).multiplyScalar(r));
    camera.aspect=aspect;camera.lookAt(target);camera.setViewOffset(1000*aspect,1000,aspect<1?0:49*aspect,aspect<1?0:43,1000*aspect,1000);camera.updateProjectionMatrix();
    source.visible=tag.visible=Boolean(ev?.pos);error.visible=!!ev?.sigma&&source.visible;
    if(source.visible){
      const p=V(ev.pos);source.position.copy(p);tag.position.copy(p);tag.position.y+=2.05;
      if(error.visible){
        error.position.copy(p);
        error.scale.set(...[ev.sigma[0],ev.sigma[2],ev.sigma[1]].map(a=>Math.max(.05,a)));
      }
    }
    for(const o of pins){
      const {st,l}=o.userData,id=st.id;
      const off=offline.includes(id),selected=sel===id;
      o.scale.setScalar(selected?.57:.37);o.material.color.set(off?0xb37959:selected?0xffffff:0x35f7d0);
      l.visible=source.visible&&ev.picks.some(k=>k.id===id&&k.enabled&&k.p!==null);
      if(l.visible){
        const delta=source.position.clone().sub(o.position);
        l.scale.y=delta.length()/l.geometry.parameters.height;
        l.position.copy(o.position).lerp(source.position,.5);l.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
        l.material.opacity=selected?.94:.33;
      }
    }
    waves.forEach((w,i)=>{
      w.visible=source.visible;
      const fraction=(Math.max(0,t-(ev?.t||0))%5)/5;
      w.position.copy(source.position);w.scale.setScalar(.014*fraction*(i?config.vs:config.vp));
      w.material.opacity=.17*(1-fraction)**2;
    });
    renderer.render(scene,camera);
  }
  return {render,rotate(dx,dy){angle-=dx*.007;elev=T.MathUtils.clamp(elev+dy*.005,-.12,1.36)},
    zoom(d){dist=T.MathUtils.clamp(dist+d*.032,28,106)},
    pick(pt,click){ray.setFromCamera(pt,camera);const h=ray.intersectObjects(pins,false)[0];if(h&&click)onSelect(h.object.userData.st.id);return !!h}};
}

