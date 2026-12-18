// Synthetic drive telemetry for this one 90 s sequence. No site parameters or control outputs.
// Frequencies are in radians per second. Only the simulation clock drives this model.
const clamp01 = x => Math.max(0, Math.min(1, x))
function ramp(t, a, b) {
  const f=clamp01((t-a)/(b-a))
  return f*f*(3-2*f)
}
function drive(t) {
  const spinning = ramp(t,0,8)*(1-ramp(t,73,80))
  const feed = ramp(t,3,12)*(1-ramp(t,71,78))
  // More resistance increases torque and jack force, and reduces speed and penetration.
  const resistance = .36 + .27*ramp(t,30,43) - .19*ramp(t,58,70)
                    + .074*Math.sin(t*.53) + .035*Math.sin(t*1.9)
  const rpm = spinning * (2.16 - .41*resistance + .039*Math.sin(t*.79))
  const torque = spinning * (260+feed*(710+930*resistance+37*Math.sin(t*2.83)))
  const thrust = 920 + feed*(4430+3480*resistance+102*Math.cos(t*1.36))
  const advanceRate = rpm * feed * (19.6 - 7.9*resistance + .44*Math.cos(t*.92))
  return {rpm, torque, thrust, advanceRate}
}
function status(t) {
  if(t===0) return '待机'
  if(t<12) return '启动'
  if(t<71) return '掘进'
  if(t<80) return '减速'
  return '保压停机'
}
// Integrate a linear ramp whose endpoint rates are per minute over dt seconds.
const increment = (left, right, dt) => (left + right) * dt / 120
export function addShield(samples) {
  const result=[]
  let turns=0, advanceMm=0
  for(const s of samples){
    const current = drive(s.t), prev = result.at(-1)
    if(prev){
      const dt=s.t-prev.t
      if(!(dt>0)) throw Error('工况时间轴必须递增')
      turns += increment(prev.rpm,current.rpm,dt)
      advanceMm += increment(prev.advanceRate,current.advanceRate,dt)
    }
    result.push({...s,...current,turns,advanceMm,
      shaftPower: current.torque * current.rpm * Math.PI / 30,
      shieldState: status(s.t)})
  }
  return result
}
// Direct, seekable sub-frame evaluation. Preserve sampled sensor health and offline flags.
export function sampleShield(samples,t) {
  const index=Math.min(samples.length-1,Math.max(0,Math.floor(t*10+1e-8)))
  const a=samples[index], b=samples[index+1]
  if(!b||t<=a.t) return a
  const dt=t-a.t, u=clamp01(dt/(b.t-a.t))
  const lerp=k=>a[k]+(b[k]-a[k])*u
  const rpm=lerp('rpm'), advanceRate=lerp('advanceRate'), torque=lerp('torque')
  return {...a, rpm, torque, thrust:lerp('thrust'), advanceRate,
    shaftPower: torque * rpm * Math.PI / 30,
    turns: a.turns + increment(a.rpm,rpm,dt),
    advanceMm: a.advanceMm + increment(a.advanceRate,advanceRate,dt),
    shieldState: status(t)}
}
