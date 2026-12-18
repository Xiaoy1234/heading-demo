// Radix-two FFT, identical to the static event analyser, with a fixed-length
// sliding window here so the spectrum needs no extra network requests.
function fft(re, im, inverse = false) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >>> 1
    for (; j & b; b >>>= 1) j ^= b
    j ^= b
    if (i < j) {
      const r = re[i], t = im[i]
      re[i] = re[j]; im[i] = im[j]
      re[j] = r; im[j] = t
    }
  }
  for (let step = 2; step <= n; step *= 2) {
    const half = step / 2
    const angle = (inverse ? 2 : -2) * Math.PI / step
    const ca = Math.cos(angle), sa = Math.sin(angle)
    for (let base = 0; base < n; base += step) {
      let cr = 1, ci = 0
      for (let i = base; i < base + half; i++) {
        const j = i + half, u = re[j] * cr - im[j] * ci, v = re[j] * ci + im[j] * cr
        re[j] = re[i] - u; im[j] = im[i] - v
        re[i] += u; im[i] += v
        const next = cr * ca - ci * sa
        ci = cr * sa + ci * ca; cr = next
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n }
}

const N=1024
const weights=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(N-1)))
const gain=weights.reduce((a,b)=>a+b)
const re=new Float64Array(N),im=new Float64Array(N)
export function snapshot(d,end){
  // Keep the latest full window. The initial 256 ms preview is labelled.
  const last=Math.max(N,Math.round(end*d.fs))-Math.round(d.start*d.fs)
  if(last<N||last>d.x.length)return null
  const bins=new Float64Array(N/2+1)
  for(const axis of [d.x,d.y,d.z]){
    im.fill(0)
    for(let j=0;j<N;j++){
      const v=axis[last-N+j]
      if(!Number.isFinite(v))return null
      re[j]=v*weights[j]
    }
    fft(re,im)
    for(let k=0;k<bins.length;k++)bins[k]+=re[k]**2+im[k]**2
  }
  let peak=1
  for(let k=0;k<bins.length;k++){
    bins[k]=Math.sqrt(bins[k])*(k===0||k===N/2?1:2)/gain
    if(k>0&&bins[k]>bins[peak])peak=k
  }
  return {bins,peak,hz:d.fs/N,preview:end<N/d.fs}
}

export function drawFrequency(el,readout,d,end){
  if(!el.onpointermove){
    el.onpointermove=e=>{el.cursor=e.offsetX}
    el.onpointerleave=()=>{el.cursor=null}
  }
  const w=el.clientWidth,h=el.clientHeight
  if(w<5||h<5)return
  const ratio=Math.min(devicePixelRatio,2)
  if(el.width!==Math.round(w*ratio)||el.height!==Math.round(h*ratio)){
    el.width=Math.round(w*ratio); el.height=Math.round(h*ratio)
  }
  const c=el.getContext('2d')
  c.setTransform(ratio,0,0,ratio,0,0); c.clearRect(0,0,w,h)
  const spec=d&&snapshot(d,end)
  if(!spec||!spec.bins[spec.peak]){readout.textContent='无有效信号';return}
  const {bins,peak,hz,preview}=spec
  const f=Math.round(hz*peak)
  const hovering=Number.isFinite(el.cursor)
  if(!hovering)readout.textContent=(preview?'预览 ':'主频 ')+f+' Hz'
  el.title='三分量合成 · 1024 点 Hann 窗 · 峰值 '+bins[peak].toPrecision(3)+' mm/s · '+(hz*peak).toFixed(1)+' Hz'
  // One-sided scale. Each column preserves the largest amplitude in its range.
  const count=Math.min(Math.floor(w/4),bins.length-1), step=w/count, top=h>52?h-16:h
  const gradient=c.createLinearGradient(0,0,0,top)
  gradient.addColorStop(0,'#63f6d9');gradient.addColorStop(.56,'#45c7df');gradient.addColorStop(1,'#2788ce')
  const max=bins[peak], db=v=>20*Math.log10(Math.max(.001,v/max))
  c.font=Math.max(10,Math.min(13,innerWidth*.0073))+'px Bahnschrift, sans-serif'
  for(let i=0;i<=4;i++){
    const x=i*(w-1)/4
    c.fillStyle='#aac9ff26';c.fillRect(x,0,1,top)
    if(top<h){
      c.fillStyle='#a4bbce';c.textAlign=i===0?'left':i===4?'right':'center'
      c.fillText(String(i*d.fs/8)+(i===4?' Hz':''),x,h-1)
    }
  }
  c.fillStyle='#aac9ff18'; c.fillRect(0,top*.5,w,1)
  for(let i=0;i<count;i++){
    const start=1+Math.floor(i*(bins.length-1)/count),stop=1+Math.floor((i+1)*(bins.length-1)/count)
    let val=0
    for(let j=start;j<stop;j++)val=Math.max(val,bins[j])
    c.fillStyle=val===max?'#ffd081':gradient
    // Relative scale from −60 dB to 0 dB, referenced to this window's peak.
    c.fillRect(i*step,top,Math.max(1,step-1.3),-(1+db(val)/60)*(top-1))
    if(hovering&&Math.floor(el.cursor/step)===i){
      c.fillStyle='#ecfbff';c.fillRect(i*step,0,1,top)
      const bin=bins.indexOf(val,start)
      readout.textContent=Math.round(bin*hz)+' Hz · '+db(val).toFixed(1)+' dB'
    }
  }
}
