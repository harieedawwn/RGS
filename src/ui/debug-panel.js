// `?debug` panel: live-edit every number in the given config objects (feel tuning). Not created in normal play.
import '../styles/debug.css';

export const DEBUG_CFG = { param: 'debug', fpsEvery: 0.5 };
export const debugEnabled = () => new URLSearchParams(location.search).has(DEBUG_CFG.param);

export function createDebugPanel(groups) {
  const el = document.createElement('aside'); el.className = 'dbg';
  const fps = document.createElement('div'); fps.className = 'dbg-fps num'; el.append(fps);
  for (const [name, obj] of Object.entries(groups)) {
    const d = document.createElement('details'); const s = document.createElement('summary'); s.textContent = name; d.append(s);
    walk(obj, '', d); el.append(d);
  }
  document.body.append(el);
  el.addEventListener('keydown', (e) => e.stopPropagation());
  let acc = 0, frames = 0, worst = 0;
  return {
    el,
    tick(dt, extra = '') {
      acc += dt; frames++; worst = Math.max(worst, dt);
      if (acc >= DEBUG_CFG.fpsEvery) { fps.textContent = `${Math.round(frames / acc)} fps · max ${(worst * 1000).toFixed(1)} ms ${extra}`; acc = 0; frames = 0; worst = 0; }
    },
  };
}
function walk(obj, prefix, parent) {
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number') parent.append(field(obj, k, prefix + k));
    else if (Array.isArray(v) && v.every((x) => typeof x === 'number')) v.forEach((_, i) => parent.append(field(v, i, `${prefix}${k}[${i}]`)));
    else if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, `${prefix}${k}.`, parent);
  }
}
function field(obj, key, label) {
  const row = document.createElement('label'); row.className = 'dbg-row';
  const span = document.createElement('span'); span.textContent = label;
  const inp = document.createElement('input'); inp.type = 'number'; inp.className = 'num';
  const val = obj[key]; inp.value = String(val);
  inp.step = val === 0 ? '0.01' : String(10 ** Math.floor(Math.log10(Math.abs(val)) - 1));
  inp.addEventListener('input', () => { const n = parseFloat(inp.value); if (Number.isFinite(n)) obj[key] = n; });
  row.append(span, inp); return row;
}
