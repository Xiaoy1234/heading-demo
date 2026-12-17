const paths={
  cube:'M12 2 2.8 7.2v9.6L12 22l9.2-5.2V7.2L12 2Zm-9 5.3 9 5 9-5m-9 5V22m-4-17 9 5',
  signal:'M2 12h4l2-5 3.2 12L15 4l2.4 11 1.7-3H22',
  layers:'m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  muted:'M3 9v6h4l5 4V5L7 9H3Zm14 1 5 5m-5 0 5-5',
  sound:'M3 9v6h4l5 4V5L7 9H3Zm13-1q4 4 0 8m3-11q6 7 0 14',
  full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  exit:'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
  location:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Zm-4.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  route:'M7 17H6a3.5 3.5 0 0 1 0-7h11a3.5 3.5 0 0 0 0-7h-3M7 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm5-3 9 3.5L12 21l2-3.5Z',
  target:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM12 2v3m0 14v3M2 12h3m14 0h3',
  lamp:'m4 18 6-6 1-4 4-4 5 5-4 4-4 1-6 6-2-2Zm8-11 5 5m-7 0 2 2M18 3l1-1m2 4 1-1',
  devices:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  clean:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  restore:'M3 4h18v16H3zM3 8h18M15 8v12',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3h.01',
  close:'m6 6 12 12M6 18 18 6', panel:'M3 4h18v16H3zM15 4v16M10 9l-3 3 3 3',
  next:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',pause:'M7 5h3v14H7zM14 5h3v14h-3z',
  play:'M7 4v16l13-8z',restart:'M4 9a8 8 0 1 1 0 6M4 4v5h5',
}
export const icon=k=>`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="${k==='play'||k==='pause'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`
export function setupIcons(){document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i))}
