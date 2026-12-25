(function (root, factory) {
  const rules = factory();
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.punishRules = rules;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function makeSequence(totalPoints, random = Math.random) {
    const points = Math.max(0, Number(totalPoints) || 0);
    const count = 24 + Math.floor(points / 2);
    return Array.from({ length: count }, () => random() < 0.5 ? 'left' : 'right');
  }

  function applyShuffle(punishment, direction, random = Math.random) {
    if (!punishment || punishment.phase !== 'shuffle') {
      return { accepted: false, wrong: false, complete: false };
    }
    if (!['left', 'right'].includes(direction) || direction !== punishment.sequence[punishment.done]) {
      punishment.penalties = (Number(punishment.penalties) || 0) + 1;
      punishment.sequence.push(...Array.from({ length: 5 }, () => random() < 0.5 ? 'left' : 'right'));
      punishment.need = punishment.sequence.length;
      return { accepted: true, wrong: true, complete: false };
    }
    punishment.done += 1;
    return { accepted: true, wrong: false, complete: punishment.done >= punishment.sequence.length };
  }

  return { makeSequence, applyShuffle };
});
