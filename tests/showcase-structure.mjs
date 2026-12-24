import assert from 'node:assert/strict';
import fs from 'node:fs';

const scene = fs.readFileSync(new URL('../scene3d.js', import.meta.url), 'utf8');
const expected = ['bangle', 'ring', 'stud', 'earring', 'pendant', 'necklace', 'lock', 'buddha'];
const supportBlock = scene.match(/const displaySupports = \{\};([\\s\\S]*?)for \(const g of Object\.values\(displaySupports\)\)/);
assert.ok(supportBlock, 'category-specific display supports block exists');
const actual = [...supportBlock[1].matchAll(/displaySupports\.(\w+)\s*=/g)].map(match => match[1]);
for (const category of expected) assert.ok(actual.includes(category), 'missing display support: ' + category);
assert.equal(new Set(actual).size, expected.length, 'display support categories should be unique');
assert.match(scene, /displayStage\.visible = resultLike;/, 'display stage only appears during finished-result state');
assert.match(scene, /support\.visible = resultLike && cat === displayCat/, 'only the matching category support is shown');
assert.match(scene, /giftBox\.visible = false;/, 'legacy gift box is hidden to prevent overlap');
assert.doesNotMatch(scene, /giftBox\.visible = resultLike;/, 'legacy gift box must not cover the new stage');
assert.match(scene, /displayStage\.scale\.setScalar\(0\.82 \+ 0\.18 \* revealE\)/, 'display stage uses the finished-item reveal animation');
assert.match(scene, /displayStage\.position\.y = GROUND \+ Math\.sin\(revealE \* Math\.PI\) \* 0\.08/, 'display stage has a restrained entrance lift');
assert.match(scene, /displayAccentLight\.intensity = 0;/, 'accent light is reset outside result state');
console.log('PASS: eight category supports, result-state visibility, legacy-box occlusion fix, reveal animation, and light reset.');
