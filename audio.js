// Locally synthesised ambience. Output is opt-in, all source gains follow the same clock.
let ac, master, air, hiss, stereo, drive, hydraulic, enabled=false;
let tick=-1, previous=-1;
function setup() {
  ac=new AudioContext();
  master=ac.createGain();master.gain.value=0;master.connect(ac.destination);
  stereo=ac.createStereoPanner();stereo.connect(master);
  const buf=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate), d=buf.getChannelData(0);
  let seed=559;
  for(let i=0;i<d.length;i++){seed=seed*16807%2147483647;d[i]=seed/1073741824-1}
  function noise(cut,q,dest) {
    const x=ac.createBufferSource(),f=ac.createBiquadFilter(),a=ac.createGain();
    f.type='bandpass';f.frequency.value=cut;f.Q.value=q;x.buffer=buf;x.loop=true;
    a.gain.value=0;x.connect(f).connect(a).connect(dest);x.start();return a;
  }
  function sine(hz,amp,dest) {
    const o=ac.createOscillator(),v=ac.createGain();o.frequency.value=hz;v.gain.value=amp;o.connect(v).connect(dest);o.start();return o;
  }
  air=noise(287,.85,master);air.gain.value=.18;
  sine(49.9,.011,master);sine(99.8,.005,master);
  hiss=noise(1630,1,stereo);
  drive=noise(110,1.9,stereo);hydraulic=noise(455,1.2,stereo);
}
export function setAudio(value) {
  if(value&&!ac)setup();
  enabled=value;
  if(ac){if(value)ac.resume(); master.gain.setTargetAtTime(value?.55:0,ac.currentTime,.07)}
}
export function mix(t,s,station,pan,playing,event) {
  if(!ac||!enabled)return;
  const now=ac.currentTime;
  master.gain.setTargetAtTime(playing?.52:0,now,.08);
  if(!playing)return;
  stereo.pan.setTargetAtTime(Math.max(-1,Math.min(pan,1)),now,.08);
  hiss.gain.setTargetAtTime(.014+.004*(s.wind||0),now,.15);
  const proximity=Math.max(0,Math.min(1,(station-87)/23))
  const speed=Math.min(1,(s.rpm||0)/2)
  drive.gain.setTargetAtTime(.32*speed*proximity,now,.1)
  hydraulic.gain.setTargetAtTime(.075*proximity*Math.min(1,(s.thrust||0)/7900),now,.17)
  const k=Math.floor(t/4.47);
  const alert=event&&previous<event.t&&t>=event.t&&t-previous<.2;
  if(k!==tick||alert) {
    tick=k;
    const o=ac.createOscillator(),v=ac.createGain();
    o.frequency.value=alert?904:1120;o.frequency.exponentialRampToValueAtTime(alert?904:1810,now+.104);
    v.gain.setValueAtTime(.0001,now);v.gain.exponentialRampToValueAtTime(alert?.055:.024,now+.005);v.gain.exponentialRampToValueAtTime(.0001,now+.19);
    o.connect(v).connect(master);o.start();o.stop(now+.2);
  }
  previous=t;
}
