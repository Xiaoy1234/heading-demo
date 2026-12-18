// The shield advances towards increasing Y (negative Z in Three). Its disc is a
// separate rigid body. Sampled totals are authoritative, even after reverse seeks.
export const FACE=119.35
// Contact crest of the middle roller on spoke 0 in art/shield/build.py.
// Apply the same rigid motion as the rendered disc, including sub-frame seeks.
export function cutterPoint(sample){
  const a=-sample.turns*2*Math.PI, c=Math.cos(a), s=Math.sin(a)
  return [1.126*c+.031*s,FACE+.268+sample.advanceMm/1000,2.21+1.126*s-.031*c]
}
export function placeShield(model,disc,sample){
  model.position.set(0,2.21,-FACE-(sample.advanceMm||0)/1000)
  disc.rotation.z=-(sample.turns||0)*Math.PI*2
}

export function installShield({T,scene,renderer,model,click,V,glow,mobile}){
  const disc=model.getObjectByName('Disc')
  if(!disc||!model.getObjectByName('Shield'))throw Error('盾构机部件加载失败')
  // Local studio reflections on metalwork, with ceiling strips and dark floor.
  const studio=new T.Scene()
  studio.background=new T.Color(0x313c45)
  const panel=(x,y,z,w,h,intensity)=>{
    const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(intensity*.86,intensity*.94,intensity),side:T.DoubleSide}))
    m.position.set(x,y,z);m.lookAt(0,0,0);studio.add(m)
  }
  panel(0,4,.1,1.4,12,3.9);panel(-5,1,0,8,1.3,1.5)
  panel(4,0,-1,5,.27,3);panel(-1,1,-6,3,2,1.15);panel(0,2,6,4,1,1.7)
  const bake=new T.PMREMGenerator(renderer)
  const env=bake.fromScene(studio,.024,.1,20).texture
  bake.dispose()
  studio.children.forEach(o=>{o.geometry.dispose();o.material.dispose()})
  model.traverse(o=>{
    if(!o.isMesh)return
    o.userData.uid='TBM-01';o.castShadow=o.receiveShadow=true;click.push(o)
    o.material.envMap=env;o.material.envMapIntensity=.85
    if(o.material.map)o.material.map.anisotropy=8
  })
  placeShield(model,disc,{})
  scene.add(model)
  function point(color,power,x,y,h,r){
    const l=new T.PointLight(color,power,r,2)
    l.position.copy(V(x,y,h));scene.add(l);return l
  }
  for(const sign of [-1,1]){
    const src=V(1.24*sign,-7.81,1)
    glow(model,src,0xd6edff,2.15,1.74,.55)
    glow(model,src,0xe4f3ff,1.25,.42,.9)
    point(0xddecff,5.4,sign*1.24,111.23,3.21,7.8)
  }
  point(0xffe2b9,7.8,-.54,110.38,2.02,7)
  point(0xc6e7ff,11,.5,113.5,2.64,5)
  point(0xc5dfff,14,1.72,120.87,1.53,6.1)
  point(0xffdfa8,7,-1.42,120.20,2.45,5)
  // Single key for relief in both the rear gantry and the inspection camera.
  const key=new T.SpotLight(0xebf3ff,68,12,.87,.69,1.9)
  key.castShadow=!mobile;key.shadow.mapSize.set(1024,1024)
  key.shadow.camera.near=.28;key.shadow.normalBias=.0025;key.shadow.bias=-.00012
  scene.add(key,key.target)
  renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  let lastFront=null,lastTurns=-10
  function update(s,station,front){
    placeShield(model,disc,s)
    model.visible=station>55
    if(lastFront!==front){
      key.position.copy(front?V(-1.26,123.2,3.78):V(-.72,107.82,3.85))
      key.target.position.copy(front?V(.15,119.3,2.04):V(.2,112.45,1.63))
      key.intensity=front?63:33
    }
    if(!mobile&&(lastFront!==front||front&&Math.abs(lastTurns-s.turns)>.00065)){
      renderer.shadowMap.needsUpdate=true
      lastTurns=s.turns
    }
    lastFront=front
  }
  return {update}
}
