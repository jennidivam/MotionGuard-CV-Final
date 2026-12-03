'use strict';
// Criterion 5: sensitivity changes detection. Same demo frames fed to two detectors (threshold 25 = sensitivity 80,
// threshold 95 = sensitivity 10): they must disagree. UI part (slider -> threshold) pending until the UI exists.
const { sensRun, summarise } = require('../lib/engine');
const { uiExists, PENDING_UI } = require('../lib/ui');
const { fail, pending } = require('../lib/util');
const ui = require('../lib/ui-checks');

module.exports = {
  id: '05', title: 'Sensitivity changes detection (low vs high, same demo frames)', criterion: 5,
  async run({ origin }) {
    const r = await sensRun(origin);
    const hi = summarise(r.data.byLabel.high), lo = summarise(r.data.byLabel.low);
    const engine = { high: hi, low: lo };
    if (!(hi.sumRatio > lo.sumRatio * 1.3)) return fail(`high sensitivity should accumulate clearly more changed-pixel ratio (>1.3x): high=${hi.sumRatio} low=${lo.sumRatio}`, engine);
    if (!(hi.withBoxes > lo.withBoxes)) return fail(`high sensitivity should have more frames with boxes: high=${hi.withBoxes} low=${lo.withBoxes}`, engine);
    if (!uiExists()) return pending(PENDING_UI + '. Engine-level part PASSED (details.engine).', { engine });
    return ui.sensitivityUi(origin, engine);
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
