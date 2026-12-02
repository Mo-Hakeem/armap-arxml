import { ArxmlDiff, ArxmlReport } from './parser';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function arxmlHtml(rep: ArxmlReport, title: string): string {
  const cards = `
    <div class="card"><div class="num">${rep.modules.length}</div><div class="lbl">ECUC modules</div></div>
    <div class="card"><div class="num">${rep.adminData.length}</div><div class="lbl">ADMIN-DATA</div></div>
    <div class="card"><div class="num ${rep.warnings.length ? 'warn' : ''}">${rep.warnings.length}</div><div class="lbl">warnings</div></div>`;

  const mods = rep.modules.map((m) => {
    const conts = m.containers.map((c) =>
      `<details><summary>${esc(c.name)} <span class="dim">${c.params.length} params</span></summary>
       <table>${c.params.map((p) =>
        `<tr><td class="mono">${esc(p.name)}</td><td class="mono">${esc(p.value ?? '—')}</td></tr>`).join('')}</table>
      </details>`).join('');
    const params = m.params.length
      ? `<table>${m.params.map((p) =>
        `<tr><td class="mono">${esc(p.name)}</td><td class="mono">${esc(p.value ?? '—')}</td></tr>`).join('')}</table>` : '';
    return `<details class="mod"><summary><b>${esc(m.name)}</b>
      <span class="dim">${m.containers.length} containers, ${m.params.length} params</span></summary>
      ${conts}${params}</details>`;
  }).join('');

  const counts = Object.entries(rep.elementCounts)
    .map(([k, v]) => `<span class="pill">${esc(k)} <b>${v}</b></span>`).join(' ');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
 body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);padding:12px;background:var(--vscode-editor-background)}
 h1{font-size:15px}.dim{opacity:.55;font-size:11px}.mono{font-family:var(--vscode-editor-font-family,monospace);font-size:11px}
 .cards{display:flex;gap:10px;margin:10px 0}.card{background:var(--vscode-sideBar-background);border:1px solid var(--vscode-panel-border);border-radius:6px;padding:8px 14px;text-align:center;min-width:80px}
 .num{font-size:20px;font-weight:600}.num.warn{color:var(--vscode-errorForeground)}.lbl{font-size:10px;opacity:.7}
 details{margin:4px 0}summary{cursor:pointer;padding:3px 0}details.mod{border-left:2px solid var(--vscode-panel-border);padding-left:10px}
 table{border-collapse:collapse;margin:4px 0 8px 16px}td{border:1px solid var(--vscode-panel-border);padding:2px 8px;font-size:11px}
 .warn-banner{background:var(--vscode-inputValidation-warningBackground);border:1px solid var(--vscode-inputValidation-warningBorder);padding:5px 10px;border-radius:4px;margin:4px 0;font-size:12px}
 .pill{display:inline-block;background:var(--vscode-badge-background);color:var(--vscode-badge-foreground);border-radius:8px;padding:1px 8px;font-size:10px;margin:2px}
</style></head><body>
<h1>ArmMap — ${esc(title)} <span class="dim mono">&lt;${esc(rep.rootTag)}&gt;</span></h1>
<div class="cards">${cards}</div>
${rep.warnings.slice(0, 20).map((w) => `<div class="warn-banner">⚠ ${esc(w)}</div>`).join('')}
<h2>ECUC Modules</h2>${mods || '<p class="dim">no ECUC modules</p>'}
<h2>Element histogram</h2><div>${counts}</div>
</body></html>`;
}

export function diffHtml(d: ArxmlDiff, aName: string, bName: string): string {
  const list = (items: string[], cls: string) =>
    items.map((i) => `<li class="${cls}">${esc(i)}</li>`).join('') || '<li class="dim">none</li>';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
 body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);padding:12px;background:var(--vscode-editor-background)}
 h1{font-size:15px}.dim{opacity:.55}ul{font-family:var(--vscode-editor-font-family,monospace);font-size:12px}
 .add{color:var(--vscode-testing-iconPassed,#4ec9b0)}.del{color:var(--vscode-errorForeground)}.chg{color:var(--vscode-charts-yellow,#cca700)}
 h2{font-size:13px;margin-top:14px}
</style></head><body>
<h1>ARXML diff: ${esc(aName)} → ${esc(bName)}</h1>
<h2 class="add">Added (${d.added.length})</h2><ul>${list(d.added, 'add')}</ul>
<h2 class="del">Removed (${d.removed.length})</h2><ul>${list(d.removed, 'del')}</ul>
<h2 class="chg">Changed (${d.changed.length})</h2><ul>${list(d.changed, 'chg')}</ul>
</body></html>`;
}
