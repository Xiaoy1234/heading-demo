// Static replay. All requests are relative to this module, including on a subpath.
const documents = new Map()
const recordings = new Map()
const axes = ['x', 'y', 'z']
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const clone = x => structuredClone(x)
function round(v, n = 0) {
  const s = 10 ** n, p = v * s, i = Math.floor(p)
  return (p - i === .5 && !(i & 1) ? i : Math.round(p)) / s
}
function numeric(v) {
  if (!['number', 'string'].includes(typeof v) || !String(v).trim() || !Number.isFinite(+v))
    throw Error('需要有限数值')
  return +v
}

async function load(file, binary = false) {
  const root = globalThis.document?.documentElement.dataset.scenario === 'wall' ? './data/wall/' : './data/'
  const url = new URL(root + file, import.meta.url)
  // Waveforms, telemetry and catalogue must always be from the same build.
  url.search = new URL(import.meta.url).search
  const response = await fetch(url)
  if (!response.ok) throw Error('无法读取仿真记录 ' + file)
  return binary ? response.arrayBuffer() : response.json()
}

function documentFor(key) {
  if (!documents.has(key)) {
    documents.set(key, load(key + '.json').catch(error => {
      documents.delete(key)
      throw error
    }))
  }
  return documents.get(key)
}

// Lossless ADC counts. A block starts with its five-bit Rice parameter.
// The last four bytes allow reading up to 24 bits from any bit offset.
function decode(buffer, scale, limit) {
  const view = new DataView(buffer)
  const data = new Uint8Array(buffer)
  const count = view.getUint32(4, true)
  if (view.getUint32(0, false) !== 0x48443031 || count > limit || count % 64)
    throw Error('无法识别波形记录')
  let p = 64
  function bits(n) {
    const value = (view.getUint32(p >>> 3, true) >>> (p & 7)) & ((1 << n) - 1)
    p += n
    return value
  }
  const raw = []
  for (let axis = 0; axis < 3; axis++) {
    const trace = new Float32Array(count)
    let last = 0, prev = 0
    for (let i = 0; i < count; i += 64) {
      const k = bits(5)
      if (k > 23) throw Error('记录参数异常')
      for (let j = i; j < i + 64; j++) {
        let high = 0
        while (!(data[p >>> 3] & (1 << (p & 7)))) {
          if (++high > 63) throw Error('记录缺失或不完整')
          p++
        }
        p++
        const z = (high << k) | bits(k)
        const next = last + ((last - prev) >> 1) + ((z >>> 1) ^ -(z & 1))
        if (next > 8388607 || next < -8388608) throw Error('记录样点异常')
        trace[j] = next * scale
        prev = last
        last = next
      }
    }
    raw.push(trace)
  }
  if (Math.ceil(p / 8) + 4 !== data.length) throw Error('记录长度异常')
  return raw
}

// Same SOS initial conditions, odd extension and 64-bit intermediates as SciPy.
function bandpass(x, filter) {
  const {sos, zi, pad} = filter, n = x.length
  const out = new Float64Array(n + 2 * pad)
  out.set(x, pad)
  for (let i = 1; i <= pad; i++) {
    out[pad - i] = 2 * x[0] - x[i]
    out[pad + n - 1 + i] = 2 * x[n - 1] - x[n - 1 - i]
  }
  for (let pass = 0; pass < 2; pass++) {
    const start = out[0]
    for (let j = 0; j < sos.length; j++) {
      const [b0, b1, b2, , a1, a2] = sos[j]
      let z0 = start * zi[j][0], z1 = start * zi[j][1]
      for (let i = 0; i < out.length; i++) {
        const v = out[i], y = b0 * v + z0
        z0 = b1 * v - a1 * y + z1
        z1 = b2 * v - a2 * y
        out[i] = y
      }
    }
    out.reverse()
  }
  return new Float32Array(out.subarray(pad, pad + n))
}

async function recording(id, cfg, filtered) {
  let item = recordings.get(id)
  if (item) recordings.delete(id)
  else {
    item = Promise.all([load(id + '.bin', true), documentFor('filter')])
      .then(([buffer, filter]) => ({
        raw: decode(buffer, filter.lsb, cfg.fs * cfg.duration), filter
      })).catch(err => {
        if (recordings.get(id) === item) recordings.delete(id)
        throw err
      })
  }
  recordings.set(id, item)
  if (recordings.size > 3) recordings.delete(recordings.keys().next().value)
  const r = await item
  if (!filtered) return r.raw
  if (!r.band) r.band = r.raw.map(x => bandpass(x, r.filter))
  return r.band
}

// In-place radix-two complex FFT for the chirp convolution below.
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

// Bluestein DFT preserves the original bin centres even for odd/prime windows.
// The final chirp has magnitude one so can be omitted for the amplitude spectrum.
function spectrum(traces, a, b, fs, include) {
  const n = b - a, hz = [], amp = []
  if (n < 4) return {hz, amp, freq: null}
  const m = 2 ** Math.ceil(Math.log2(2 * n - 1))
  const kr = new Float64Array(m), ki = new Float64Array(m)
  const wr = new Float64Array(n), wi = new Float64Array(n)
  let gain = 0
  for (let i = 0; i < n; i++) {
    const phase = Math.PI * ((i * i) % (2 * n)) / n
    const weight = .5 - .5 * Math.cos(2 * Math.PI * i / (n - 1))
    kr[i] = Math.cos(phase); ki[i] = Math.sin(phase)
    if (i) { kr[m-i] = kr[i]; ki[m-i] = ki[i] }
    wr[i] = weight * kr[i]; wi[i] = -weight * ki[i]
    gain += weight
  }
  fft(kr, ki)
  const re = new Float64Array(m), im = new Float64Array(m)
  const energy = new Float64Array(1 + Math.floor(n / 2))
  for (const row of traces) {
    let mean = 0
    for (let i = a; i < b; i++) mean += row[i]
    mean /= n
    re.fill(0); im.fill(0)
    for (let i = 0; i < n; i++) {
      const v = row[a+i] - mean
      re[i] = wr[i] * v; im[i] = wi[i] * v
    }
    fft(re, im)
    for (let i = 0; i < m; i++) {
      const r = re[i]
      re[i] = r * kr[i] - im[i] * ki[i]
      im[i] = r * ki[i] + im[i] * kr[i]
    }
    fft(re, im, true)
    for (let i = 0; i < energy.length; i++) energy[i] += re[i] ** 2 + im[i] ** 2
  }
  let max = -1, freq = 0
  for (let i = 0; i < energy.length; i++) {
    const value = Math.sqrt(energy[i]) / gain * (i === 0 || 2 * i === n ? 1 : 2)
    if (i > 0 && value > max) { max = value; freq = i * fs / n }
    if (include) { hz.push(round(i * fs / n, 5)); amp.push(round(value, 9)) }
  }
  return {hz, amp, freq}
}

function stats(rows, start, end) {
  if (end <= start || end > rows[0].length) return {rms:null, peak:null}
  let sum = 0, largest = 0
  for (let i = start; i < end; i++) {
    const v = rows[0][i] ** 2 + rows[1][i] ** 2 + rows[2][i] ** 2
    sum += v
    if (v > largest) largest = v
  }
  return {rms: Math.sqrt(sum / (end - start)), peak: Math.sqrt(largest)}
}

async function wave(q) {
  const cfg = await documentFor('config')
  const id = q.get('id'), fs = cfg.fs
  if (!cfg.stations.some(s => s.id === id)) throw Error('未知台站')
  const start = numeric(q.get('start') ?? 0), end = numeric(q.get('end') ?? start + 1)
  if (end - start > 8.000001 || end <= start || end <= 0 || start >= cfg.duration)
    throw Error('波形时窗须与记录重叠且不超过 8 秒')
  const a = round(Math.max(0, start) * fs), b = round(Math.min(cfg.duration, end) * fs)
  if (b <= a) throw Error('记录窗短于 1 个采样点')
  const filtered = ['1', 'true'].includes(q.get('filter'))
  const rows = await recording(id, cfg, filtered)
  const last = Math.min(b, rows[0].length)
  const {hz, amp, freq} = spectrum(rows, a, last, fs, !['0', 'false'].includes(q.get('fft')))
  const result = {id, start:a/fs, end:b/fs, fs, filtered, freq, fft:{hz,amp},
    ...stats(rows, a, last), noise:stats(rows, Math.max(0, a - 800), a).rms}
  for (let j = 0; j < 3; j++) {
    const values = new Array(b-a).fill(null)
    for (let i = a; i < last; i++) values[i-a] = round(rows[j][i], 8)
    result[axes[j]] = values
  }
  return result
}

const lo = [-26,42,-18], hi = [26,134,26]
const zeros = n => Array.from({length:n}, () => new Float64Array(n))
const median = v => {
  v.sort((a,b) => a-b)
  return (v[(v.length-1)>>1] + v[v.length>>1])/2
}

// Jacobi rotations on a 3x3 or 4x4 normal matrix. The square-root
// eigenvalue ratio is the spatial/Jacobian singular-value ratio.
function condition(matrix) {
  const a = matrix.map(row => row.slice()), n = a.length
  for (let it = 0; it < 64; it++) {
    let p = 0, q = 1, largest = 0
    for (let i = 0; i < n; i++) for (let j = i+1; j < n; j++) {
      if (Math.abs(a[i][j]) > largest) { largest = Math.abs(a[i][j]); p=i; q=j }
    }
    if (largest < 1e-12) break
    const angle = .5 * Math.atan2(2*a[p][q], a[q][q]-a[p][p])
    const c = Math.cos(angle), s = Math.sin(angle)
    const u = a[p][p], v = a[q][q], w = a[p][q]
    a[p][p] = c*c*u - 2*c*s*w + s*s*v
    a[q][q] = s*s*u + 2*c*s*w + c*c*v
    a[p][q] = a[q][p] = 0
    for (let k = 0; k < n; k++) if (k !== p && k !== q) {
      const x = a[k][p], y = a[k][q]
      a[k][p] = a[p][k] = c*x - s*y
      a[k][q] = a[q][k] = s*x + c*y
    }
  }
  const d = a.map((row,i) => row[i])
  return Math.min(...d) <= 0 ? Infinity : Math.sqrt(Math.max(...d) / Math.min(...d))
}

function inverse(matrix, damping=0) {
  const n = matrix.length
  const a = matrix.map((row,i) => {
    const r = new Float64Array(2*n)
    r.set(row); r[i] += damping; r[n+i] = 1
    return r
  })
  for (let j = 0; j < n; j++) {
    let p = j
    for (let i = j+1; i < n; i++) if (Math.abs(a[i][j]) > Math.abs(a[p][j])) p = i
    const pivot = a[p][j]
    if (Math.abs(pivot) < 1e-14) return null
    const row = a[p]; a[p] = a[j]; a[j] = row
    for (let k = 0; k < 2*n; k++) row[k] /= pivot
    for (let i = 0; i < n; i++) if (i !== j) {
      const m = a[i][j]
      for (let k = 0; k < 2*n; k++) a[i][k] -= m*row[k]
    }
  }
  return a.map(r => r.subarray(n))
}

function coarseFit(xyz, rel, scale) {
  let best = Infinity, model
  const dt = new Float64Array(xyz.length)
  for (let x = lo[0]; x <= hi[0]; x += 4) {
    for (let y = lo[1]; y <= hi[1]; y += 4) {
      for (let z = lo[2]; z <= hi[2]; z += 4) {
        for (let i = 0; i < xyz.length; i++) {
          const s = xyz[i]
          dt[i] = rel[i] - Math.sqrt((x-s[0])**2 + (y-s[1])**2 + (z-s[2])**2)
        }
        const sorted = dt.slice().sort()
        const offset = (sorted[(dt.length-1)>>1] + sorted[dt.length>>1])/2
        let cost = 0
        for (let i = 0; i < dt.length; i++) cost += Math.abs(dt[i]-offset)/scale[i]
        if (cost < best) { best = cost; model = [x,y,z,offset] }
      }
    }
  }
  return model
}

function solve(stations, picks, vp, fs) {
  const n = picks.length
  const failed = reason => ({pos:null, origin:null, sigma:null, quality:'D', reason})
  if (n < 5) return {rms:null, ...failed('有效台站不足 5 个')}
  const xyz = picks.map(p => stations.find(s => s.id === p.id).pos)
  const g = zeros(3)
  const center = axes.map((_,k) => xyz.reduce((v,s) => v+s[k], 0) / n)
  for (const s of xyz) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    g[i][j] += (s[i]-center[i])*(s[j]-center[j])
  if (condition(g) > 40) return {rms:null, ...failed('台阵近共线或共面')}

  const ref = Math.min(...picks.map(p => p.p))
  const rel = picks.map(p => (p.p - ref) * vp)
  const scale = picks.map(p => vp/fs * clamp(18 / Math.max(p.snr,1), .52, 2.8))
  // Distances, residuals and origin offset are in metres. Minimise
  // sum(sqrt(1+r²)-1) using damped Newton steps and a bounded line search.
  function evaluate(m) {
    const normal = zeros(4), curvature = zeros(4), gradient = new Float64Array(4)
    const residuals = []
    let cost = 0
    for (let i = 0; i < n; i++) {
      const x = m[0]-xyz[i][0], y = m[1]-xyz[i][1], z = m[2]-xyz[i][2]
      const dist = Math.sqrt(x*x+y*y+z*z)
      const raw = dist + m[3] - rel[i]
      const r = raw / scale[i], h = Math.sqrt(1+r*r), inv = 1/Math.max(dist,1e-9)
      residuals.push(-raw * 1000 / vp)
      cost += h-1
      const dir = [x*inv, y*inv, z*inv, 1]
      for (let j = 0; j < 4; j++) {
        gradient[j] += r/h * dir[j]/scale[i]
        for (let k = 0; k < 4; k++) {
          const val = dir[j]*dir[k] / (h * scale[i]**2)
          normal[j][k] += val
          curvature[j][k] += val / (h*h)
          if (j < 3 && k < 3)
            curvature[j][k] += r/h/scale[i] * inv * ((j===k ? 1 : 0)-dir[j]*dir[k])
        }
      }
    }
    return {cost, normal, curvature, gradient, residuals}
  }

  let m = coarseFit(xyz,rel,scale), fit = evaluate(m), damping = .01
  let converged = false
  for (let it = 0; it < 120; it++) {
    // At a bound, freeze only directions whose negative gradient points out
    // of the box. Solve for the remaining coordinates and origin together.
    // Rebuild this active set every iteration so a bound can be released.
    const gradient = fit.gradient.slice(), curvature = fit.curvature.map(row => row.slice())
    for (let j = 0; j < 3; j++) {
      if ((m[j] === lo[j] && gradient[j] >= 0) || (m[j] === hi[j] && gradient[j] <= 0)) {
        gradient[j] = 0
        for (let k = 0; k < 4; k++) curvature[j][k] = curvature[k][j] = Number(j === k)
      }
    }
    const gradientNorm = Math.hypot(...gradient)
    if (gradientNorm < 1e-7) { converged = true; break }
    // At floating-point precision the objective can stop decreasing a step
    // before the gradient threshold. Require a sub-micrometre Newton correction
    // using the undamped Hessian, independent of the current damping factor.
    if (gradientNorm < 1e-6) {
      const h = inverse(curvature)
      if (h && Math.hypot(...h.map(row => row.reduce((v,a,j) => v+a*gradient[j],0))) < 1e-6) {
        converged = true; break
      }
    }
    const mat = inverse(curvature, damping)
    if (!mat) { damping *= 8; continue }
    const delta = mat.map(row => -row.reduce((s,v,j) => s + v*gradient[j], 0))
    const proposal = m.map((v,j) => j === 3 ? v+delta[j] : clamp(v+delta[j],lo[j],hi[j]))
    const next = evaluate(proposal)
    if (next.cost < fit.cost) {
      const diff = fit.cost - next.cost
      m = proposal; fit = next; damping = Math.max(1e-9,damping/3)
      if (diff < 1e-13 * (1+fit.cost)) { converged = true; break }
    } else {
      damping *= 6
      if (damping > 1e10) break
    }
  }
  for (let i = 0; i < n; i++) picks[i].residual = round(fit.residuals[i],4)
  const rmsValue = Math.hypot(...fit.residuals)/Math.sqrt(n), rms = round(rmsValue,4)
  if (!converged || lo.some((v,i) => m[i] <= v+1e-7 || m[i] >= hi[i]-1e-7) || condition(fit.normal)>40)
    return {rms, ...failed('定位越界或几何约束不足')}
  const covariance = inverse(fit.normal)
  if (!covariance) return {rms, ...failed('定位越界或几何约束不足')}
  const sigma = axes.map((_,i) => Math.sqrt(covariance[i][i]*Math.max(1,2*fit.cost/(n-4))))
  const maxSigma = Math.max(...sigma)
  if (rmsValue > 1.2 || maxSigma > 6) return {rms, ...failed('走时残差或位置不确定度过大')}
  let quality = 'C', reason = '台阵约束偏弱，建议复核'
  if (n>=9 && rmsValue<=.30 && maxSigma<=1.5) { quality='A'; reason='台阵约束充分，走时一致' }
  else if (n>=7 && rmsValue<=.6 && maxSigma<=3) { quality='B'; reason='定位可用，建议核对残差' }
  return {quality, reason, rms, origin:round(ref+m[3]/vp,7),
    pos:m.slice(0,3).map(x => round(x,4)), sigma:sigma.map(x => round(x,3))}
}

async function locate(body) {
  const [cfg, catalogue] = await Promise.all([documentFor('config'), documentFor('events')])
  const event = clone(catalogue.events.find(e => e.id === body?.id))
  if (!event) throw Error('无效事件')
  const changes = body.picks === undefined ? [] : body.picks
  if (!Array.isArray(changes) || changes.length > cfg.stations.length) throw Error('无效拾取列表')
  if (!changes.length) return event
  const changed = new Set()
  for (const edit of changes) {
    const p = event.picks.find(s => s.id === edit?.id)
    if (!p) throw Error('未知台站')
    if (changed.has(p.id)) throw Error('台站重复')
    changed.add(p.id)
    if ('enabled' in edit) {
      if (typeof edit.enabled !== 'boolean') throw Error('enabled 必须为布尔值')
      p.enabled = edit.enabled
    }
    if (p.p === null) {
      if (p.enabled || edit.p != null) throw Error('缺测台站不能参与定位')
    } else if ('p' in edit) {
      const t = numeric(edit.p)
      if (t < 0 || t >= cfg.duration || Math.abs(t-event.t) > .1) throw Error('P 拾取超出事件窗口')
      p.p = t
    }
  }
  for (const p of event.picks) p.residual = null
  const active = event.picks.filter(p => p.enabled && p.p !== null)
  event.used = active.length
  for (const key of ['snr','freq','peak']) {
    const v = active.map(p => p[key])
    event[key] = !v.length ? null : round(key === 'peak' ? Math.max(...v) : median(v),4)
  }
  return Object.assign(event, solve(cfg.stations, active, cfg.vp, cfg.fs))
}

export async function api(path, body) {
  const [endpoint, query] = path.split('?')
  const q = new URLSearchParams(query)
  if (endpoint === '/api/wave') return wave(q)
  if (endpoint === '/api/locate') return locate(body)
  if (endpoint === '/api/telemetry' && q.has('t')) {
    const t = numeric(q.get('t'))
    const {samples} = await documentFor('telemetry')
    if (t < 0 || t > samples[samples.length - 1].t) throw Error('时间超出记录')
    return clone(samples[Math.floor(t*10 + 1e-8)])
  }
  if (['/api/config','/api/events','/api/telemetry'].includes(endpoint))
    return clone(await documentFor(endpoint.slice(5)))
  throw Error('接口不存在')
}
