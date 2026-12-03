'use strict';
// Criterion 4: motion -> visible boxes. Engine part: demo scene through detector (boxes appear while the
// person walks, none while the room is still). UI part (overlay pixels + motion state): pending until Uma's files exist.
const { sensRun, summarise } = require('../lib/engine');
const { uiExists, PENDING_UI } = require('../lib/ui');
const { pass, fail, pending } = require('../lib/util');
const ui = require('../lib/ui-checks');

module.exports = {
  id: '04', title: 'Motion -> visible boxes (demo + fake camera)', criterion: 4,
  async run({ origin }) {
    const r = await sensRun(origin);
    const hi = r.data.byLabel.high, s = summarise(hi);
    const firstActive = hi.findIndex((x) => !x.warmup);
    const early = hi.slice(firstActive, firstActive + 5);           // demo is still for its first 2 s (30 frames)
    const engine = { summary: s, earlyBoxes: early.map((x) => x.n), gum: r.gum };
    if (r.data.submitted < 50) return fail('too few frames processed: ' + r.data.submitted, engine);
    if (s.withBoxes < 10) return fail(`expected >=10 frames with boxes while the demo person walks, got ${s.withBoxes}`, engine);
    if (s.withBoxes === s.active) return fail('boxes on every frame: no still period detected (false positives?)', engine);
    if (r.gum !== 0) return fail('demo mode called getUserMedia ' + r.gum + 'x', engine);
    if (r.data.byLabel.high.some((x) => x.n > 20)) return fail('more than 20 boxes (contract max)', engine);
    if (!uiExists()) return pending(PENDING_UI + '. Engine-level part PASSED (details.engine).', { engine });
    return ui.motionBoxesUi(origin, engine);
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
