// Minimal XML parser + AUTOSAR ARXML model (no deps).

export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
  start?: number; // offset of '<' in source
  end?: number;   // offset just past matching '>'
}

export function parseXml(src: string): XmlNode {
  let i = 0;
  const n = src.length;
  const root: XmlNode = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack: XmlNode[] = [root];

  const top = () => stack[stack.length - 1];

  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { top().text += src.slice(i); break; }
    if (lt > i) top().text += src.slice(i, lt);
    if (src.startsWith('<!--', lt)) {
      const e = src.indexOf('-->', lt + 4);
      i = e < 0 ? n : e + 3;
      continue;
    }
    if (src.startsWith('<![CDATA[', lt)) {
      const e = src.indexOf(']]>', lt + 9);
      top().text += e < 0 ? src.slice(lt + 9) : src.slice(lt + 9, e);
      i = e < 0 ? n : e + 3;
      continue;
    }
    if (src.startsWith('<?', lt) || src.startsWith('<!', lt)) {
      const e = src.indexOf('>', lt + 2);
      i = e < 0 ? n : e + 1;
      continue;
    }
    if (src.startsWith('</', lt)) {
      const e = src.indexOf('>', lt + 2);
      const name = src.slice(lt + 2, e).trim();
      // pop to matching tag
      for (let s = stack.length - 1; s > 0; s--) {
        if (stack[s].tag === name) {
          const done = stack[s];
          const closeEnd = src.indexOf('>', lt + 2);
          done.end = closeEnd < 0 ? n : closeEnd + 1;
          stack.length = s;
          break;
        }
      }
      i = e + 1;
      continue;
    }
    // open tag
    let j = lt + 1;
    while (j < n && /[\w:.-]/.test(src[j])) j++;
    const tag = src.slice(lt + 1, j);
    const attrs: Record<string, string> = {};
    // parse attributes until '>' or '/>'
    while (j < n) {
      while (j < n && /\s/.test(src[j])) j++;
      if (src[j] === '>') { j++; break; }
      if (src[j] === '/' && src[j + 1] === '>') { j += 2; break; }
      const am = /^([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/.exec(src.slice(j));
      if (!am) { j++; continue; }
      attrs[am[1]] = am[3] ?? am[4] ?? '';
      j += am[0].length;
    }
    const selfClosed = src[j - 2] === '/' && src[j - 1] === '>';
    const node: XmlNode = { tag, attrs, children: [], text: '', start: lt, end: j };
    top().children.push(node);
    if (!selfClosed) stack.push(node);
    i = j;
  }
  return root;
}

// ---------- ARXML helpers ----------
export function local(tag: string): string {
  const i = tag.indexOf(':');
  return i >= 0 ? tag.slice(i + 1) : tag;
}
export function findAll(el: XmlNode, name: string, out: XmlNode[] = []): XmlNode[] {
  if (local(el.tag) === name) out.push(el);
  for (const c of el.children) findAll(c, name, out);
  return out;
}
export function children(el: XmlNode, name?: string): XmlNode[] {
  return el.children.filter((c) => name === undefined || local(c.tag) === name);
}
export function shortName(el: XmlNode): string | undefined {
  const c = children(el, 'SHORT-NAME')[0];
  return c?.text.trim() || undefined;
}
export function textOf(el: XmlNode, name: string): string | undefined {
  const c = children(el, name)[0];
  return c?.text.trim() || undefined;
}

export interface ArxmlModule {
  name: string;
  containers: { name: string; params: { name: string; value?: string }[] }[];
  params: { name: string; value?: string }[];
}
export interface ArxmlReport {
  rootTag: string;
  adminData: string[];
  modules: ArxmlModule[];
  elementCounts: Record<string, number>;
  warnings: string[];
}

function paramValue(p: XmlNode): string | undefined {
  return textOf(p, 'VALUE') ?? textOf(p, 'NUMERICAL-VALUE-VALUE')
    ?? findAll(p, 'VALUE')[0]?.text.trim() ?? undefined;
}

export function analyzeArxml(xml: string): ArxmlReport {
  const root = parseXml(xml);
  const warnings: string[] = [];
  const counts: Record<string, number> = {};
  const walk = (el: XmlNode) => {
    const t = local(el.tag);
    counts[t] = (counts[t] ?? 0) + 1;
    for (const c of el.children) walk(c);
  };
  walk(root);

  const adminData = findAll(root, 'ADMIN-DATA')
    .map((ad) => findAll(ad, 'SHORT-NAME').map((s) => s.text.trim()).slice(0, 3).join(', '))
    .filter(Boolean);

  const modules: ArxmlModule[] = [];
  for (const m of [...findAll(root, 'ECUC-MODULE-CONFIGURATION'),
                   ...findAll(root, 'ECUC-MODULE-VARIANT-PRECOMPILE')]) {
    const name = shortName(m);
    if (!name) continue;
    const mod: ArxmlModule = { name, containers: [], params: [] };
    for (const c of children(m)) {
      const t = local(c.tag);
      if (t === 'ECUC-CONTAINER-VALUE') {
        const cn = shortName(c);
        if (!cn) continue;
        const params = children(c, 'ECUC-PARAMETER-VALUE')
          .map((p) => ({ name: shortName(p) ?? '?', value: paramValue(p) }))
          .filter((p) => p.name !== '?');
        mod.containers.push({ name: cn, params });
      } else if (t === 'ECUC-PARAMETER-VALUE') {
        const pn = shortName(c);
        if (pn) mod.params.push({ name: pn, value: paramValue(c) });
      }
    }
    modules.push(mod);
  }

  // validate: duplicate sibling short-names, params without VALUE
  const checkDups = (el: XmlNode) => {
    const seen = new Map<string, number>();
    for (const c of el.children) {
      const sn = shortName(c);
      if (sn) seen.set(sn, (seen.get(sn) ?? 0) + 1);
      checkDups(c);
    }
    for (const [sn, n] of seen) {
      if (n > 1) warnings.push(`duplicate SHORT-NAME "${sn}" x${n} under ${local(el.tag)}`);
    }
  };
  checkDups(root);
  for (const p of findAll(root, 'ECUC-PARAMETER-VALUE')) {
    if (!paramValue(p)) {
      warnings.push(`ECUC-PARAMETER-VALUE "${shortName(p) ?? '?'}" has no VALUE`);
    }
  }

  return {
    rootTag: local(root.children[0]?.tag ?? '#document'),
    adminData, modules,
    elementCounts: Object.fromEntries(
      Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 15)),
    warnings,
  };
}

// ---------- semantic diff ----------
function fingerprint(el: XmlNode): string {
  const parts: string[] = [];
  const rec = (e: XmlNode) => {
    parts.push(local(e.tag));
    const sn = shortName(e);
    if (sn) parts.push('SN=' + sn);
    const v = textOf(e, 'VALUE') ?? textOf(e, 'TEXTUAL-VALUE');
    if (v) parts.push('V=' + v);
    for (const c of e.children) rec(c);
  };
  rec(el);
  return parts.join('|');
}

export function collectNames(el: XmlNode, acc = new Map<string, string>()) {
  const sn = shortName(el);
  if (sn) acc.set(sn, fingerprint(el));
  for (const c of el.children) collectNames(c, acc);
  return acc;
}

export interface ArxmlDiff {
  added: string[]; removed: string[]; changed: string[];
}
export function diffArxml(aXml: string, bXml: string): ArxmlDiff {
  const a = collectNames(parseXml(aXml));
  const b = collectNames(parseXml(bXml));
  return {
    added: [...b.keys()].filter((k) => !a.has(k)).sort(),
    removed: [...a.keys()].filter((k) => !b.has(k)).sort(),
    changed: [...a.keys()].filter((k) => b.has(k) && a.get(k) !== b.get(k)).sort(),
  };
}

// ---------- round-trip-safe edit (text-splice; never reserializes) ----------

export function findByShortName(root: XmlNode, name: string): XmlNode[] {
  const out: XmlNode[] = [];
  const walk = (el: XmlNode) => {
    if (shortName(el) === name) out.push(el);
    for (const c of el.children) walk(c);
  };
  walk(root);
  return out;
}

function escXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Replace (or insert) the <VALUE> child of `parent`. Returns new XML or null. */
export function setElementValue(xml: string, parent: XmlNode, value: string): string | null {
  if (parent.start === undefined || parent.end === undefined) return null;
  const v = children(parent, 'VALUE')[0];
  if (v && v.start !== undefined && v.end !== undefined) {
    const openEnd = xml.indexOf('>', v.start) + 1;
    const closeStart = xml.lastIndexOf('</', v.end - 1);
    if (openEnd <= 0 || closeStart < openEnd) return null;
    return xml.slice(0, openEnd) + escXml(value) + xml.slice(closeStart);
  }
  // no VALUE child — insert before parent's close tag
  const closeStart = xml.lastIndexOf('</', parent.end - 1);
  if (closeStart < parent.start) return null;
  const indent = /\n([ \t]*)<\/[^>]+>\s*$/.exec(xml.slice(parent.start, closeStart + 2))?.[1] ?? '  ';
  return xml.slice(0, closeStart) + `<VALUE>${escXml(value)}</VALUE>\n${indent}` + xml.slice(closeStart);
}

/** Remove an element span; also drops a now-empty whitespace-only line. */
export function deleteElement(xml: string, node: XmlNode): string | null {
  if (node.start === undefined || node.end === undefined) return null;
  let s = node.start, e = node.end;
  // extend to include leading indent + trailing newline if the line becomes empty
  const lineStart = xml.lastIndexOf('\n', s - 1) + 1;
  const between = xml.slice(lineStart, s);
  const lineEnd = xml.indexOf('\n', e);
  const after = lineEnd < 0 ? '' : xml.slice(e, lineEnd);
  if (/^[ \t]*$/.test(between) && /^[ \t]*$/.test(after)) {
    s = lineStart;
    e = lineEnd < 0 ? xml.length : lineEnd + 1;
  }
  return xml.slice(0, s) + xml.slice(e);
}
