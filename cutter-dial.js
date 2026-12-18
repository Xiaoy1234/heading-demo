// Front elevation of the simulated 4.24 m cutter, with 46 SVG units per metre.
// Static parts are shared with <use>. Only the disc and its index rotate.
let dialSerial = 0
export function cutterDial() {
  const id = 'tbmDial' + (++dialSerial) + '-'
  const paint = key => `url(#${id}${key})`
  const use = (part, transform) => `<use href="#${id}${part}" transform="${transform}"/>`
  const repeat = (n, draw) => Array.from({length:n}, (_,i)=>draw(i)).join('')
  const around = (part, n, start=0) => repeat(n, i=>use(part, `rotate(${start+i*360/n})`))
  const linear = (key, colors, vertical=false) =>
    `<linearGradient id="${id}${key}" ${vertical?'x2="0%" y2="100%"':'x2="100%" y2="68%"'}>
      ${colors.map((color,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${color}"/>`).join('')}
    </linearGradient>`
  return `<svg class="cutterDial" viewBox="-120 -120 240 240" width="100%" height="100%"
    xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <defs>
      ${linear('steel',['#51657c','#e3f3ff','#93aec0','#496079','#bdcfdb','#708497'])}
      ${linear('gold',['#ad5522','#ffb53d','#ffdb80','#eda33b','#b66525'])}
      ${linear('edge',['#48231d','#ac3a20','#fa6435','#ffab4c','#bb3823'],true)}
      ${linear('roll',['#182634','#45607b','#acc3d6','#627890','#253645','#111822'],true)}
      ${linear('alloy',['#667b90','#d7ecf8','#aecbd9','#52667d','#283548'],true)}
      <radialGradient id="${id}well">
        <stop offset=".32" stop-color="#0a101a"/>
        <stop offset=".46" stop-color="#152c41"/>
        <stop offset=".76" stop-color="#1b3549"/>
        <stop offset=".9" stop-color="#071423"/>
      </radialGradient>
      <radialGradient id="${id}shine" cx="28%" cy="20%" r="80%">
        <stop stop-color="#ffe8bc" stop-opacity=".17"/>
        <stop offset=".56" stop-color="#b3dcff" stop-opacity="0"/>
        <stop offset="1" stop-color="#030b16" stop-opacity=".18"/>
      </radialGradient>
      <g id="${id}roller">
        <rect x="-8.6" y="-6.8" width="17.2" height="13.6" rx="1.4" fill="#14202b" stroke="#29120a"/>
        <rect x="-7.7" y="-4.6" width="15.4" height="9.2" fill="${paint('alloy')}"/>
        <rect x="-5.5" y="-5.9" width="11" height="11.8" fill="${paint('roll')}"/>
        <rect x="-2.9" y="-6.9" width="5.8" height="13.8" fill="${paint('alloy')}"/>
        <path d="M0-7.4V7.4" stroke="#d3e5ed" stroke-width="1.65"/>
      </g>
      <g id="${id}arm">
        <path d="M72-14H85V16H72L76 0Z" fill="${paint('gold')}"/>
        <path d="M20-15H85V13H20Z" fill="#060e1a"/>
        <path d="M21-13H85V11H21Z" fill="${paint('edge')}"/>
        <path d="M24-11.5H85" stroke="#ffd061" stroke-width="3.4"/>
        <path d="M24 8.5H85" stroke="#3a1d19" stroke-width="4"/>
        ${repeat(6,i=>`<rect x="${26+9.6*i}" y="6" width="6.6" height="6" fill="${paint('alloy')}"/>`)}
        <path d="M26 11H83" stroke="#d8efff" stroke-width="1.5" stroke-dasharray="6.6 3"/>
      </g>
      <g id="${id}short">
        <path d="M53-7H86V7H53Z" fill="${paint('gold')}" stroke="#522411"/>
        <path d="M55.5 1H83" stroke="#162537" stroke-width="10"/>
        ${repeat(3,i=>`<rect x="${56+10.2*i}" y="-3.5" width="7.2" height="8.5" fill="${paint('alloy')}"/>`)}
        <path d="M56 4H84" stroke="#cfe9f6" stroke-width="1.6" stroke-dasharray="7.2 3"/>
      </g>
      <g id="${id}tooth">
        <rect x="85.8" y="-4.8" width="8.2" height="9.6" rx=".65" fill="#181b23"/>
        <path d="M87-3H93.4V4H87Z" fill="${paint('alloy')}"/>
        <path d="M87 3.4H93.4" stroke="#d4eefc" stroke-width="1.6"/>
        <circle cx="94" cy="6.3" r="1.13" fill="#4c3020"/>
      </g>
      <circle id="${id}bolt" cx="24.4" r="1.4" fill="#293448"/>
      <g id="${id}pair">
        ${repeat(2,i=>`<g transform="rotate(${60*i})">
          ${use('arm','rotate(0)')}
          ${repeat(3,j=>use('roller',`translate(${(i?32:40)+20*j},-1.4)`))}
          ${use('short','rotate(30)')}
        </g>`)}
      </g>
      <g id="${id}scale">
        <path d="M0-118V-108" stroke="#a4d0db" stroke-width="2"/>
        <path d="M0-116V-110" transform="rotate(15)" stroke="#6c96a7" stroke-width="1.8"/>
      </g>
    </defs>
    <g fill="none">
      <circle r="106" stroke="#23455b" stroke-width="3"/>
      <circle r="113.5" stroke="#58798c" stroke-width="3" pathLength="120" stroke-dasharray=".24 .76"/>
      ${around('scale',12)}
    </g>
    <circle r="99" fill="${paint('well')}" stroke="#06101a" stroke-width="3"/>
    <g data-cutter-disc>
      <circle r="54" fill="none" stroke="#081422" stroke-width="8"/>
      <circle r="54" fill="none" stroke="#798d9d" stroke-width="4"/>
      <circle r="52" fill="none" stroke="#af6441" stroke-width="1.3"/>
      ${around('pair',3)}
      <g fill="none">
        <circle r="90.5" stroke="${paint('steel')}" stroke-width="14"/>
        <circle r="90.5" stroke="#cd4324" stroke-width="10.5"/>
        <circle r="93.8" stroke="${paint('gold')}" stroke-width="4.8"/>
      </g>
      ${around('tooth',36,1)}
      <circle r="27.5" fill="${paint('steel')}" stroke="#271918" stroke-width="1.3"/>
      ${around('bolt',24,7.5)}
      <circle r="22.3" fill="#cf4929"/>
      <circle r="18.8" fill="${paint('gold')}" stroke="#ffe8a4"/>
      <g transform="rotate(90) scale(1 .8)">
        ${repeat(3,j=>use('roller',`translate(0,${(j-1)*13})`))}
      </g>
      <path d="M0-106A106 106 0 0 1 98-40" stroke="#4ae4cd" stroke-width="3.6" fill="none"/>
      <path d="M-5-119H5L0-108Z" fill="#6cffe7"/>
      <circle cy="-106" r="6" fill="#4ae4cd" opacity=".3"/>
      <circle cy="-106" r="3" fill="#d9fff6"/>
    </g>
    <circle r="98" fill="${paint('shine')}"/>
  </svg>`
}

export function updateDial(svg, sample) {
  // The inspection camera looks down the drive axis from the cutting face.
  const angle = -360 * sample.turns
  svg.querySelector('[data-cutter-disc]').setAttribute('transform', `rotate(${angle})`)
}
