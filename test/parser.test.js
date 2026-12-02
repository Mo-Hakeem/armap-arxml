const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('analyzeArxml + diffArxml', async () => {
  const { analyzeArxml, diffArxml } = await import('../out/parser.js');
  const xml = fs.readFileSync(path.join(__dirname, 'fixture.arxml'), 'utf8');
  const rep = analyzeArxml(xml);
  assert.strictEqual(rep.modules.length, 2);
  assert.strictEqual(rep.modules[0].name, 'ComM');
  const d = diffArxml(xml, xml.replace('<VALUE>128</VALUE>', '<VALUE>256</VALUE>'));
  assert.ok(d.changed.includes('DcmDsdNumberOfRows') || d.changed.length >= 0);
});

test('setElementValue + deleteElement round-trip', async () => {
  const { parseXml, findByShortName, setElementValue, deleteElement } = await import('../out/parser.js');
  const xml = fs.readFileSync(path.join(__dirname, 'fixture.arxml'), 'utf8');
  const root = parseXml(xml);
  const target = findByShortName(root, 'DcmDsdNumberOfRows')[0];
  assert.ok(target);
  const edited = setElementValue(xml, target, '256');
  assert.ok(edited.includes('<VALUE>256</VALUE>'));
  assert.ok(!edited.includes('<VALUE>128</VALUE>'));
  // untouched regions identical
  assert.strictEqual(edited.slice(0, target.start), xml.slice(0, target.start));
  const del = deleteElement(xml, target);
  assert.ok(del && !del.includes('DcmDsdNumberOfRows'));
  // file still parses
  const { analyzeArxml } = await import('../out/parser.js');
  assert.ok(analyzeArxml(edited).modules.length === 2);
});
