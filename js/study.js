/* Prototype Evaluation (CSEN 909): the A/B switch, study mode and the start link for each round.
   Not part of the product. Everything here is read from the page address:
     ?design=A | B   which version of the teacher workflow to show (A = Milestone 3 as submitted, the default)
     ?study=1        hide the demo controls (role switch, Shortcuts, Reset demo) during a test session
     ?scenario=S1|S2&start=1
                     reset the demo and load one exam, already read by the scanner and waiting for the teacher:
                     S1 = Omar Khaled · Maths · Fractions and Word Problems
                     S2 = Karim Samir · Maths · Fractions and Sharing
                     "start=1" is then removed from the address, so reloading the page keeps the participant's work.
   Example: index.html?design=B&study=1&scenario=S2&start=1#/teacher/home */
(function () {
  'use strict';
  const UI = window.UI = window.UI || {};
  const store = window.EduTech;
  const q = new URLSearchParams(location.search);

  UI.design = String(q.get('design') || 'A').toUpperCase() === 'B' ? 'B' : 'A';
  UI.isB = UI.design === 'B';
  UI.study = q.get('study') === '1';
  document.documentElement.setAttribute('data-design', UI.design);
  if (UI.study) document.documentElement.setAttribute('data-study', '1');

  const SCENARIOS = { S1: ['omar', 'maths-fractions'], S2: ['karim', 'maths-sharing'] };
  const sc = SCENARIOS[String(q.get('scenario') || '').toUpperCase()];
  if (sc && q.get('start') === '1') {
    store.init();
    store.actions.reset();
    store.actions.submitExam(sc[0], sc[1], 3);
    store.actions.runOCR(sc[1] + '-' + sc[0]);
    q.delete('start');
    const rest = q.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + (location.hash || '#/teacher/home'));
  }
})();
