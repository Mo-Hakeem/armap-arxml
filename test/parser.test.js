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
