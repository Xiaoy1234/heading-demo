// All time-domain coordinates are derived from sample indices, including pick edits.
const colors = ['#54e8d9','#72b9ff','#e0aa78']
const axes = ['x','y','z']
const line='#8cb7c327', grey='#9bb5c4'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const px=()=>clamp(window.innerWidth*.007,11,16)
export const fmt=(v,n=1)=>{
  if(!Number.isFinite(v))return '—'
  const rounded=v.toFixed(n)
  return Number(rounded)===0?(0).toFixed(n):rounded
}

function surface(el) {
  const w=el.clientWidth, h=el.clientHeight, d=Math.min(devicePixelRatio,2)
  if(!w||!h) return
  const c=el.getContext('2d')
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){
    el.width=Math.round(w*d); el.height=Math.round(h*d)
  }
  c.setTransform(d,0,0,d,0,0)
  c.clearRect(0,0,w,h)
  c.font=`${px()}px "Segoe UI","Microsoft YaHei UI",sans-serif`
  c.textBaseline='middle'
  c.lineWidth=1
  return {c,w,h}
}
function text(c,x,y,s,color=grey,align='left'){
  c.textAlign=align; c.fillStyle=color; c.fillText(s,x,y)
}
function stroke(c,x1,y1,x2,y2,color=line) {
  c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.strokeStyle=color; c.stroke()
}
export function empty(el,msg) {
  const a=surface(el)
  if(a) text(a.c,a.w/2,a.h/2,msg,grey,'center')
}
export function spark(el,arr,color) {
  const a=surface(el)
  if(!a||arr.length<2) return
  const {c,w,h}=a, min=Math.min(...arr), max=Math.max(...arr)
  const y=v=>max>min?h*.83-(h*.68)*(v-min)/(max-min):h*.55
  const g=c.createLinearGradient(0,0,0,h)
  g.addColorStop(0,color+'38'); g.addColorStop(1,color+'00')
  c.beginPath()
  arr.forEach((v,i)=>c.lineTo(1+i/(arr.length-1)*(w-4),y(v)))
  c.lineWidth=1.5; c.strokeStyle=color; c.stroke()
  c.lineTo(w,h); c.lineTo(0,h); c.fillStyle=g; c.fill()
  c.beginPath(); c.arc(w-3,y(arr.at(-1)),2,0,Math.PI*2); c.fillStyle=color; c.fill()
}

// Preserve extrema when reducing many sample points to one display pixel.
// Never draw a false zero line through a dropped station.
function path(c,arr,x0,y0,w,scale,lo,hi,color) {
  const stride=Math.max(1,Math.floor((hi-lo)/w))
  c.beginPath()
  let up=false
  for(let i=lo;i<hi;i+=stride){
    let low=Infinity,high=-Infinity,il=i,ih=i
    for(let j=i;j<Math.min(hi,i+stride);j++){
      const v=arr[j]
      if(v==null) continue
      if(v<low){ low=v;il=j }
      if(v>high){ high=v;ih=j }
    }
    if(low===Infinity){up=false;continue}
    const x=x0+w*(i-lo)/(hi-lo)
    const y=y0-(il<=ih?low:high)*scale
    if(!up){ c.moveTo(x,y); up=true } else c.lineTo(x,y)
    if(il!==ih) c.lineTo(x,y0-(il<=ih?high:low)*scale)
  }
  c.lineWidth=1.18; c.strokeStyle=color; c.stroke(); c.lineWidth=1
}
function peak(d,lo,hi) {
  let p=0
  for(const key of axes) for(let i=lo;i<hi;i++) p=Math.max(p,Math.abs(d[key][i]||0))
  return Math.max(p*1.06,1e-6)
}
export function stream(el,d,end,span,shot=false){
  const a=surface(el)
  if(!a)return
  // A fixed preview of the recording's first second avoids an empty chart at 00:00.
  const preview=end<span
  const {c,w,h}=a, hi=Math.round((Math.max(span,end)-d.start)*d.fs), lo=hi-Math.round(span*d.fs)
  const p=peak(d,lo,hi), l=20, right=w>475?78:0, width=w-l-right
  for(let j=0;j<=12;j++) stroke(c,l+j*width/12,0,l+j*width/12,h)
  axes.forEach((k,i)=>{
    const y=h*(i+.5)/3
    stroke(c,l,y,w-right,y)
    text(c,0,y,k.toUpperCase(),colors[i])
    path(c,d[k],l,y,width,h*.145/p,lo,hi,colors[i])
    if(right) text(c,w-1,y,[`±${fmt(p,p>=.01?3:4)}`,'mm/s',preview?'首秒预览':`${fmt(span,1)} s`][i],grey,'right')
  })
  const cursor=preview?l+width*end/span:w-right
  stroke(c,cursor,0,cursor,h,'#74e8deba')
  if(shot){
    const origin=l+width*(1-.18/span)
    stroke(c,origin,0,origin,h,'#ffbd58')
    text(c,origin-6,8,'激发', '#ffca7e','right')
  }
  if(preview&&!right)text(c,w-3,7,'首秒预览',grey,'right')
}
function box(a,l=44,r=13,b=25,t=10){
  const {c,w,h}=a
  return {c,w,h,l,r,b,t,iw:w-l-r,ih:h-t-b}
}
function grid(box,n,xmax,xmin=0,unit='ms'){
  const {c,l,t,iw,ih}=box
  for(let i=0;i<=n;i++){
    const x=l+iw*i/n
    stroke(c,x,t,x,t+ih)
    text(c,x,t+ih+14,fmt(xmin+(xmax-xmin)*i/n,0)+(i===n?' '+unit:''),grey,i===n?'right':i===0?'left':'center')
  }
}
function limits(d,t){
  return [(d.start-t)*1e3,(d.start-t+d.x.length/d.fs)*1e3]
}
export function wave(el,d,t,pick,cursor=null){
  const a=surface(el)
  if(!a)return
  const b=box(a,51,18,24,18),{c,t:top,l,iw,ih}=b
  const [lo,hi]=limits(d,t)
  const x=tm=>l+(tm-d.start)*d.fs/d.x.length*iw
  const p=peak(d,0,d.x.length)
  grid(b,a.w<309?4:5,hi,lo)
  for(let j=0;j<3;j++){
    const y=top+ih*(j+.5)/3
    stroke(c,l,y,l+iw,y)
    if(j)stroke(c,l,top+ih*j/3,l+iw,top+ih*j/3,'#a8c6dc0c')
    text(c,4,y,'XYZ'[j],colors[j])
    text(c,l-7,y-ih*.123,fmt(p,p>=.01?3:4),grey,'right')
    text(c,l-7,y+ih*.123,fmt(-p,p>=.01?3:4),grey,'right')
    path(c,d[axes[j]],l,y,iw,ih*.123/p,0,d.x.length,colors[j])
  }
  const crowded=pick.s!=null&&pick.p!=null&&Math.abs(x(pick.s)-x(pick.p))<px()*1.15
  for(const [v,k,color] of [[pick.s,'S','#cfacff'],[pick.p,'P','#ffbf68']]){
    if(v==null||x(v)<l||x(v)>l+iw)continue
    c.setLineDash([4,3]); stroke(c,x(v),top,x(v),top+ih,color); c.setLineDash([])
    const shift=crowded?(k==='P'?-1:1)*(pick.p<=pick.s?1:-1)*px()*.46:0
    text(c,x(v)+shift,8,k,color,'center')
  }
  if(cursor!=null){
    const q=waveTime(el,d,cursor), i=Math.round((q-d.start)*d.fs)
    stroke(c,x(q),top,x(q),top+ih,'#d5e5f2aa')
    const tip=`${fmt((q-t)*1000,2)} ms  ·  ${axes.map(k=>fmt(d[k][i],4)).join(' / ')} mm/s`
    const width=c.measureText(tip).width+16, off=clamp(x(q)-width/2,0,a.w-width)
    c.fillStyle='#162f3f';c.fillRect(off,0,width,19)
    text(c,off+8,10,tip,'#f1f8fb')
  }
}
export function waveTime(el,d,offset){
  const i=clamp(Math.round((offset-51)/(el.clientWidth-69)*d.x.length),0,d.x.length-1)
  return d.start+i/d.fs
}
export function spectrum(el,d){
  const a=surface(el)
  if(!a)return
  const b=box(a,53,10),{c,l,t,iw,ih}=b
  const f=d.fft, max=Math.max(...f.amp,1e-8)*1.1
  grid(b,a.w>310?4:2,d.fs/2,0,'Hz')
  for(let i=0;i<=3;i++){
    const y=t+ih*i/3
    stroke(c,l,y,l+iw,y)
    text(c,l-6,y,fmt(max*(1-i/3),max>=.01?3:5),grey,'right')
  }
  c.beginPath()
  f.hz.forEach((v,i)=>c.lineTo(l+iw*v*2/d.fs,t+ih*(1-f.amp[i]/max)))
  c.strokeStyle=colors[0];c.lineWidth=1.6;c.stroke()
  c.lineTo(l+iw,t+ih);c.lineTo(l,t+ih)
  const g=c.createLinearGradient(0,t,0,t+ih)
  g.addColorStop(0,'#51eade70');g.addColorStop(1,'#51eade06')
  c.fillStyle=g;c.fill()
}

// Hann STFT. 64 samples at 4 kHz = 16 ms. Hop 4 samples, no zero padding.
// Sum squared magnitudes of three orthogonal components before converting to dB.
const palette=['#09162e','#1c4079','#1767a5','#1399b4','#25d4be','#9fe1ae','#fdd578','#ff7752']
function color(v){
  const p=clamp(v,0,.999999)*(palette.length-1),k=Math.floor(p)
  const channel=(i,x)=>parseInt(palette[i].slice(x,x+2),16)
  return [1,3,5].map(x=>channel(k,x)*(1-p+k)+channel(k+1,x)*(p-k))
}
const maps=new WeakMap()
function stft(d){
  if(maps.has(d))return maps.get(d)
  const N=64,H=4,cols=1+Math.floor((d.x.length-N)/H),rows=N/2+1
  if(cols<1)return null
  const power=new Float64Array(cols*rows)
  let mx=1e-16
  for(let k=0;k<rows;k++){
    const real=[],imag=[]
    for(let n=0;n<N;n++){
      const win=.5-.5*Math.cos(2*Math.PI*n/(N-1)),ang=-2*Math.PI*k*n/N
      real.push(Math.cos(ang)*win); imag.push(Math.sin(ang)*win)
    }
    for(let j=0;j<cols;j++){
      let total=0
      for(const key of axes){
        const x=d[key]
        let re=0,im=0
        for(let n=0;n<N;n++){re+=x[j*H+n]*real[n];im+=x[j*H+n]*imag[n]}
        total+=re*re+im*im
      }
      mx=Math.max(mx,total);power[(rows-1-k)*cols+j]=total
    }
  }
  const cv=document.createElement('canvas')
  cv.width=cols; cv.height=rows
  const ctx=cv.getContext('2d'),img=ctx.createImageData(cols,rows)
  power.forEach((v,i)=>{
    const db=10*Math.log10(Math.max(1e-9,v/mx))
    img.data.set([...color(1+db/60),255],4*i)
  })
  ctx.putImageData(img,0,0)
  const frame={cv,first:(N-1)/2,last:(N-1)/2+H*(cols-1)}
  maps.set(d,frame)
  return frame
}
export function spectrogram(el,d,tEvent){
  const a=surface(el), img=stft(d)
  if(!a||!img)return
  const b=box(a,41,42),{c,l,t,iw,ih}=b
  const [lo,hi]=limits(d,tEvent)
  grid(b,a.w>310?5:2,hi,lo)
  c.drawImage(img.cv,l+iw*img.first/d.x.length,t,iw*(img.last-img.first)/d.x.length,ih)
  for(let i=0;i<=4;i++){
    const y=t+ih*i/4
    text(c,l-6,y,fmt(d.fs/2*(1-i/4),0),grey,'right')
    stroke(c,l,y,l+iw,y)
  }
  const g=c.createLinearGradient(0,t+ih,0,t)
  palette.forEach((v,i)=>g.addColorStop(i/(palette.length-1),v))
  c.fillStyle=g;c.fillRect(l+iw+8,t,6,ih)
  for(let i=0;i<4;i++)text(c,l+iw+18,t+ih*i/3,String(-20*i))
  text(c,l-6,t+ih+14,'Hz',grey,'right')
}
