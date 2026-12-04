/* Grade Review: header, tabs and the release / notify bar (wireframe screen 8, features T2, T3, T4, X1).
   The three tabs live in review-questions.js, review-gaps.js and review-history.js. */
(function () {
  'use strict';
  const { h, icon } = UI;
  const store = window.EduTech;
  const A = store.actions;
  const T = UI.teacher;
  T.reviewTabs = T.reviewTabs || {};
  T.selected = T.selected || {};          // examId -> selected question number

  const finalMark = m => (m.teacher !== null && m.teacher !== undefined) ? m.teacher : m.ai;
  T.finalMark = finalMark;
  T.total = ex => Object.values(ex.marks).reduce((s, m) => s + finalMark(m), 0);
  T.editable = ex => ex.stage === 'graded' || ex.stage === 'recheck';

  /* ---------- Design B only (Prototype Evaluation, ?design=B) ---------- */
  const KIND_LABEL = { weakness: 'Weakness', recurring: 'Recurring mistake', redflag: 'Red flag' };
  const KIND_OF = { 'Weakness': 'weakness', 'Recurring mistake': 'recurring', 'Red flag': 'redflag' };

  /* B1: open the tab that holds an item, scroll to it and highlight it briefly. */
  T.jump = function (examId, tab, targetId, q) {
    if (q) T.selected[examId] = q;
    UI.go('#/teacher/review/' + examId + '/' + tab);
    setTimeout(() => {
      const el = document.getElementById(targetId); if (!el) return;
      el.scrollIntoView({ block: 'center' }); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true });
      el.classList.add('b-flash'); setTimeout(() => el.classList.remove('b-flash'), 1700);
    }, 80);
  };
  /* Where an item named in a correction lives ("Question 5 mark", "Weakness", "Red flag"). */
  function placeOf(ex, label) {
    const m = /^Question (\d+) mark$/.exec(label);
    if (m) { const q = Number(m[1]); return { key: 'q' + q, label: 'Q' + q + ' mark', tab: 'questions', target: 'recheck-' + q, q, open: !!ex.marks[q].recheck }; }
    const g = ex.gaps.find(x => x.kind === KIND_OF[label]);
    return { key: 'g' + (g ? g.id : label), label, tab: 'gaps', target: 'gap-' + (g ? g.id : ''), open: !!(g && g.recheck) };
  }
  T.placeOf = placeOf;
  /* B1: everything that must be decided before the main button unlocks, open and done. */
  T.todo = function (ex) {
    const t = store.state.templates[ex.templateId]; const items = []; const seen = new Set();
    const add = it => { if (!seen.has(it.key)) { seen.add(it.key); items.push(it); } };
    if (ex.stage === 'graded') {
      ex.gaps.forEach(g => add(g.recheck ? { key: 'g' + g.id, label: KIND_LABEL[g.kind], tab: 'gaps', target: 'gap-' + g.id, open: true, recheck: true }
        : { key: 'g' + g.id, label: KIND_LABEL[g.kind], tab: 'gaps', target: 'gap-' + g.id, open: g.status === 'suggested' }));
      if (t.practice) add({ key: 'practice', label: 'Practice', tab: 'feedback', target: 'practice-card', open: !ex.practiceDecided });
    } else if (ex.stage === 'recheck') {
      const since = ex.changeNotes.length ? ex.changeNotes[ex.changeNotes.length - 1].at : ex.releasedAt;
      ex.corrections.filter(c => c.phase === 'after release' && c.at >= since).forEach(c => c.affected.forEach(a => add(Object.assign(placeOf(ex, a), { recheck: true }))));
    }
    Object.entries(ex.marks).filter(([, m]) => m.recheck).forEach(([q]) => add(Object.assign(placeOf(ex, 'Question ' + q + ' mark'), { recheck: true })));
    ex.gaps.filter(g => g.recheck).forEach(g => add({ key: 'g' + g.id, label: KIND_LABEL[g.kind], tab: 'gaps', target: 'gap-' + g.id, open: true, recheck: true }));
    return items.map(i => Object.assign(i, { done: !i.open }));
  };
  function todoList(ex, items) {
    const left = items.filter(i => !i.done).length;
    return h('div', { class: 'todo', role: 'group', 'aria-label': 'What is left' },
      h('span', { class: 'small todo__label' }, left ? (ex.stage === 'recheck' ? 'Re-check left:' : 'Left to decide:') : 'All done:'),
      items.map(i => i.done
        ? h('span', { class: 'todo__item todo__item--done' }, icon('check', 16), i.label, h('span', { class: 'sr-only' }, ', done'))
        : h('button', { type: 'button', class: 'todo__item' + (i.recheck ? ' todo__item--recheck' : ''), title: 'Go to ' + i.label, onClick: () => T.jump(ex.id, i.tab, i.target, i.q) },
          icon(i.recheck ? 'refresh' : 'arrow-right', 16), i.label)));
  }
  /* B2: one clear way in to correcting a misread, from the sticky bar. */
  T.misreadDialog = misreadDialog;
  function misreadDialog(ex) {
    const t = store.state.templates[ex.templateId]; const german = t.language === 'de'; const first = T.firstName(ex.studentId);
    UI.dialog(close => [h('h2', null, 'Correct a misread'),
      h('p', { class: 'secondary' }, 'Compare what ' + first + ' wrote with what the computer read, then pick the answer that was read wrong.'),
      h('div', { class: 'misread-row', style: { border: 0, padding: '0 12px' }, 'aria-hidden': 'true' }, h('span', { class: 'small secondary' }, ''),
        h('span', { class: 'small secondary', style: { fontWeight: 600 } }, first + ' wrote'), h('span', { class: 'small secondary', style: { fontWeight: 600 } }, 'The computer read'), h('span')),
      h('ul', { class: 'misread-list' }, t.questions.map(qi => { const a = ex.answers.find(x => x.q === qi.q);
        return h('li', { class: 'misread-row' }, h('strong', { title: qi.label }, 'Q' + qi.q), T.handwriting(a.truth, german), h('span', null, a.text),
          UI.button({ label: 'Correct', icon: 'edit', variant: 'secondary', title: 'Correct question ' + qi.q, onClick: () => { close(); T.editText(ex, qi.q); } })); })),
      h('div', { class: 'dialog__foot' }, UI.button({ label: 'Close', variant: 'ghost', onClick: close }))]);
  }

  /* Show the result of an action: a toast, with Undo when it worked. */
  T.done = function (r, message, undoable) {
    if (!r.ok) { UI.toast(r.reason, { tone: 'recheck' }); return false; }
    if (message) UI.toast(message, undoable === false ? {} : { action: { label: 'Undo', onClick: () => A.undo() } });
    return true;
  };

  /* Ask for a reason (dismissing a flag, keeping an old mark, removing a weakness: rule R6). */
  T.askReason = function (o) {
    let chosen = o.options[0]; let other = '';
    const otherInput = h('input', { class: 'input', placeholder: 'Type the reason', 'aria-label': 'Other reason', onInput: e => { other = e.target.value; } });
    UI.dialog(close => [h('h2', null, o.title), h('p', { class: 'secondary' }, o.text),
      h('fieldset', { class: 'stack-sm', style: { border: 0, padding: 0, margin: 0 } }, h('legend', { class: 'sr-only' }, 'Reason'),
        o.options.concat(['Other reason']).map((label, i) => h('label', { class: 'checkbox' },
          h('input', { type: 'radio', name: 'reason', checked: i === 0, onChange: () => { chosen = label; } }), label))),
      otherInput,
      o.note ? h('p', { class: 'small secondary' }, o.note) : null,
      h('div', { class: 'dialog__foot' }, UI.button({ label: 'Cancel', variant: 'ghost', onClick: close }),
        UI.button({ label: o.confirm, variant: o.danger ? 'danger' : 'primary', onClick: () => {
          const reason = chosen === 'Other reason' ? other.trim() : chosen;
          if (!reason) { otherInput.focus(); UI.toast('Type the reason first.', { tone: 'recheck' }); return; }
          close(); o.onConfirm(reason);
        } }))]);
  };

  /* Edit extracted text after grading: the start of Correction Impact Flags. */
  T.editText = function (ex, q) {
    const a = ex.answers.find(x => x.q === q); const german = store.state.templates[ex.templateId].language === 'de';
    const builtOn = ['Question ' + q + ' mark · ' + (ex.marks[q].ai) + ' / ' + store.state.templates[ex.templateId].questions.find(x => x.q === q).max]
      .concat(ex.gaps.filter(g => g.status !== 'dismissed' && g.basedOn.includes(q)).map(g => (g.kind === 'redflag' ? 'Red flag · ' : g.kind === 'weakness' ? 'Weakness · ' : 'Recurring mistake · ') + g.label));
    const input = h('input', { class: 'input', value: a.text, lang: german ? 'de' : 'en', 'aria-label': 'Corrected text' });
    UI.dialog(close => [h('h2', null, 'Correct the extracted text · Question ' + q),
      ex.stage === 'released' ? h('div', { class: 'callout callout--recheck', style: { padding: '12px 16px' } }, icon('refresh', 20),
        h('span', { class: 'small' }, T.firstName(ex.studentId) + ' already saw these results. Everything built on this text will be marked Re-check, and the student sees "second look" until you finish.')) : null,
      T.paper(ex, { only: [q] }),
      h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'The computer read'), h('p', { class: 'body-l', style: { color: 'var(--danger-fg)' } }, a.text)),
      h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Change it to'), input),
      h('div', null, h('p', { class: 'field__label' }, 'Results built on this text'), h('ul', { class: 'stack-sm', style: { margin: '6px 0 0', paddingLeft: '20px' } }, builtOn.map(b => h('li', null, b)))),
      h('div', { class: 'dialog__foot' }, UI.button({ label: 'Cancel', variant: 'ghost', onClick: close }),
        UI.button({ label: 'Save correction', icon: 'check', onClick: () => {
          const r = A.correctText(ex.id, q, input.value);
          if (!r.ok) { UI.toast(r.reason, { tone: 'recheck' }); return; }
          close(); T.impact(ex.id, q, a.text, input.value.trim(), r.affected);
        } }))]);
    setTimeout(() => { input.focus(); input.select(); }, 0);
  };

  /* "Your correction affects N results" */
  T.impact = function (examId, q, from, to, affected) {
    UI.dialog(close => [h('div', { class: 'row' }, UI.badge('refresh', { bg: 'recheck-bg', fg: 'recheck-fg' }), h('h2', null, 'Your correction affects ' + UI.plural(affected.length, 'result'))),
      h('p', { class: 'secondary' }, 'Question ' + q + ': "' + from + '" is now "' + to + '". These were built on the old text, so they are marked Re-check:'),
      h('ul', { class: 'stack-sm', style: { listStyle: 'none', padding: 0, margin: 0 } }, affected.map(a => {
        const kids = [UI.badge(a.startsWith('Question') ? 'file' : a === 'Red flag' ? 'flag' : 'target', { size: 'sm', iconSize: 18, bg: 'recheck-bg', fg: 'recheck-fg' }), h('strong', { class: 'grow' }, a), UI.chip('Re-check needed')];
        if (!UI.isB) return h('li', { class: 'list-row', style: { borderColor: 'var(--recheck-border)' } }, kids);
        /* Design B: each result is a link to where it is re-checked. */
        const p = T.placeOf(store.views.exam(examId), a);
        return h('li', null, h('button', { type: 'button', class: 'list-row', style: { borderColor: 'var(--recheck-border)', width: '100%', cursor: 'pointer', font: 'inherit', textAlign: 'left', background: 'var(--bg-surface)' },
          title: 'Go to ' + a, onClick: () => { close(); T.jump(examId, p.tab, p.target, p.q); } }, kids, icon('chevron-right', 18)));
      })),
      h('div', { class: 'dialog__foot' }, UI.button({ label: 'Undo correction', variant: 'ghost', onClick: () => { A.undo(); close(); UI.toast('Correction undone.', { tone: 'info' }); } }),
        UI.button({ label: 'Re-check now', icon: 'arrow-right', onClick: () => { close(); T.selected[examId] = q; UI.go('#/teacher/review/' + examId + '/questions'); } }))]);
  };

  function releaseItems(ex) {
    const t = store.state.templates[ex.templateId]; const total = T.total(ex);
    const conf = ex.gaps.filter(g => g.status === 'confirmed');
    const items = [['file', 'Grade: ' + total + ' / ' + t.max + ' (' + UI.pct(total, t.max) + '%)'], ['message', 'Your feedback on ' + t.questions.length + ' questions']]
      .concat(conf.filter(g => g.kind === 'weakness').map(g => ['target', 'Weakness: ' + g.label]))
      .concat(conf.filter(g => g.kind === 'redflag').map(g => ['flag', g.childLabel + ' (your confirmed red flag)']))
      .concat(ex.practiceApproved ? [['book', 'Practice: ' + t.practice.title]] : []);
    if (t.practice && !ex.practiceApproved) items.push(['book', ex.practiceDecided ? 'No practice this time (you chose "Not this time")' : 'Practice: not decided yet']);
    return items;
  }
  function releaseDialog(ex) {
    const t = store.state.templates[ex.templateId]; const total = T.total(ex);
    const conf = ex.gaps.filter(g => g.status === 'confirmed');
    const items = [['file', 'Grade: ' + total + ' / ' + t.max + ' (' + UI.pct(total, t.max) + '%)'], ['message', 'Your feedback on ' + t.questions.length + ' questions']]
      .concat(conf.filter(g => g.kind === 'weakness').map(g => ['target', 'Weakness: ' + g.label]))
      .concat(conf.filter(g => g.kind === 'redflag').map(g => ['flag', g.childLabel + ' (your confirmed red flag)']))
      .concat(ex.practiceApproved ? [['book', 'Practice: ' + t.practice.title]] : []);
    if (UI.isB && t.practice && !ex.practiceApproved) items.push(['book', 'No practice this time (you chose "Not this time")']);   // Design B: always say what happens to practice
    const first = T.firstName(ex.studentId);
    UI.dialog(close => [h('h2', null, 'Release results to ' + first + '?'), h('p', { class: 'secondary' }, first + ' will be notified and will see:'),
      h('ul', { class: 'stack-sm', style: { listStyle: 'none', padding: 0, margin: 0 } }, items.map(([ic, l]) => h('li', { class: 'row' }, h('span', { style: { color: 'var(--text-brand)' } }, icon(ic, 20)), l))),
      h('div', { class: 'callout callout--info', style: { padding: '10px 14px' } }, icon('info', 18), h('span', { class: 'small secondary' }, 'You can still correct anything later. If a released grade changes, ' + first + ' sees a short note that you approve first.')),
      h('div', { class: 'dialog__foot' }, UI.button({ label: 'Cancel', variant: 'ghost', onClick: close }),
        UI.button({ label: 'Release results', icon: 'send', onClick: () => { const r = A.release(ex.id); close(); if (T.done(r, 'Results released to ' + first + '.', false)) { T.lastAction = { examId: ex.id, label: 'Released just now' }; UI.go('#/teacher/home'); } } }))]);
  }

  function noteDialog(ex) {
    const draft = A.draftNote(ex.id); const before = ex.released; const total = T.total(ex); const max = before.max;
    const changed = before.questions.filter(bq => finalMark(ex.marks[bq.q]) !== bq.mark);
    const ta = h('textarea', { class: 'textarea', rows: '4', 'aria-label': 'Note to ' + T.firstName(ex.studentId) }, draft);
    UI.dialog(close => [h('h2', null, 'Grade changed after release'),
      h('div', { class: 'row row--wrap' }, changed.map(bq => h('div', { class: 'stat' }, h('span', { class: 'small secondary' }, 'Question ' + bq.q), h('strong', null, bq.mark + ' → ' + finalMark(ex.marks[bq.q]) + ' points'))),
        h('div', { class: 'stat' }, h('span', { class: 'small secondary' }, 'Total'), h('strong', null, before.score + ' → ' + total + ' (' + before.pct + '% → ' + UI.pct(total, max) + '%)'))),
      h('div', { class: 'row' }, h('span', { class: 'field__label' }, 'Note to ' + T.firstName(ex.studentId)), UI.chip('AI suggestion')), ta,
      h('p', { class: 'small muted' }, 'Written in simple words for a Grade 4 student. You can edit it. The parent is told too.'),
      h('div', { class: 'dialog__foot' }, UI.button({ label: 'Cancel', variant: 'ghost', onClick: close }),
        UI.button({ label: 'Approve and send', icon: 'send', onClick: () => { const r = A.approveNote(ex.id, ta.value); close(); if (T.done(r, 'Note sent to ' + T.firstName(ex.studentId) + '. The results now show what changed.', false)) { T.lastAction = { examId: ex.id, label: 'Note sent just now' }; UI.go('#/teacher/home'); } } }))]);
  }

  function bottomBar(ex) {
    const t = store.state.templates[ex.templateId]; const total = T.total(ex); const open = store.views.openRechecks(ex.id);
    const bar = h('div', { class: 'total-bar' },
      h('div', { class: 'grow' }, h('span', { class: 'small secondary', style: { fontWeight: 600 } }, 'Total and final mark'),
        h('div', { class: 'row' }, h('strong', { style: { fontSize: 'var(--fs-h2)' } }, total + ' / ' + t.max), h('span', { class: 'secondary' }, '(' + UI.pct(total, t.max) + '%)'),
          ex.stage === 'graded' ? UI.pill('AI suggested, you confirm', 'brand', 'sparkle') : null,
          ex.released && total !== ex.released.score ? UI.pill('was ' + ex.released.score + ' / ' + t.max, 'recheck', 'refresh') : null)));
    if (UI.isB && ex.stage !== 'released') {
      /* Design B: a "What's left" checklist instead of a count, and practice must be decided before release. */
      const items = T.todo(ex); const left = items.filter(i => !i.done).length;
      if (items.length) bar.appendChild(todoList(ex, items));
      if (ex.stage === 'graded') bar.appendChild(UI.button({ label: 'Confirm grades and release', icon: 'check', disabled: left > 0 || !A.canRelease(ex.id).ok, onClick: () => releaseDialog(ex) }));
      else bar.appendChild(UI.button({ label: 'Notify student of change', icon: 'send', disabled: left > 0, onClick: () => noteDialog(ex) }));
    } else if (UI.isB) {
      bar.appendChild(h('p', { class: 'small secondary' }, 'Released ' + UI.day(ex.releasedAt) + '.'));
      bar.appendChild(UI.button({ label: 'Correct a misread', icon: 'edit', variant: 'secondary', onClick: () => misreadDialog(ex) }));
    } else if (ex.stage === 'graded') {
      const can = A.canRelease(ex.id);
      if (!can.ok) bar.appendChild(h('p', { class: 'small secondary', id: 'release-hint' }, can.reason));
      bar.appendChild(UI.button({ label: 'Confirm grades and release', icon: 'check', disabled: !can.ok, describedBy: 'release-hint', onClick: () => releaseDialog(ex) }));
    } else if (ex.stage === 'recheck') {
      if (open) bar.appendChild(h('p', { class: 'small', id: 'notify-hint', style: { color: 'var(--recheck-fg)', fontWeight: 600 } }, 'Resolve ' + UI.plural(open, 're-check') + ' first'));
      bar.appendChild(UI.button({ label: 'Notify student of change', icon: 'send', disabled: !!open, describedBy: 'notify-hint', onClick: () => noteDialog(ex) }));
    } else if (ex.stage === 'released') {
      bar.appendChild(h('p', { class: 'small secondary' }, 'Released ' + UI.day(ex.releasedAt) + '. Spot a misread? Use "Edit extracted text" on the question.'));
    }
    return bar;
  }


  /* ---------- Design B: guided review (one step per stage instead of three tabs) ---------- */
  T.visited = {};
  T.noteDraft = {};
  function guidedSteps(ex) {
    const t = store.state.templates[ex.templateId]; const first = T.firstName(ex.studentId);
    if (ex.stage === 'recheck') {
      const items = T.todo(ex); const steps = [];
      const qi = items.filter(i => i.tab === 'questions'), gi = items.filter(i => i.tab === 'gaps');
      if (qi.length) steps.push({ id: 'questions', label: 'Re-check marks', open: qi.filter(i => !i.done).length, kind: 'recheck' });
      if (gi.length) steps.push({ id: 'gaps', label: 'Re-check gaps and flags', open: gi.filter(i => !i.done).length, kind: 'recheck' });
      steps.push({ id: 'notify', label: 'Notify ' + first, final: true });
      return steps;
    }
    const undecided = ex.gaps.filter(g => g.status === 'suggested').length; const gapRe = ex.gaps.filter(g => g.recheck).length;
    const markRe = Object.values(ex.marks).filter(m => m.recheck).length;
    return [
      { id: 'questions', label: 'Check the marks', open: markRe, kind: 'recheck', look: !(T.visited[ex.id] || {}).questions, hint: 'Look over ' + t.questions.length + ' marks' },
      { id: 'gaps', label: 'Gaps and flags', open: undecided + gapRe, kind: gapRe ? 'recheck' : 'decide' },
      t.practice ? { id: 'feedback', label: 'Feedback and practice', open: ex.practiceDecided ? 0 : 1, kind: 'decide' } : { id: 'feedback', label: 'Feedback', open: 0 },
      { id: 'release', label: 'Release to ' + first, final: true }
    ];
  }
  const stepDone = s => !s.final && !s.open && !s.look;
  function stepper(ex, steps, cur) {
    return h('ol', { class: 'b-steps', 'aria-label': 'Review steps' }, steps.map((s, i) => {
      const done = stepDone(s);
      const pill = s.final ? null : s.open ? UI.pill(s.open + (s.kind === 'recheck' ? ' to re-check' : ' to decide'), s.kind === 'recheck' ? 'recheck' : 'brand')
        : done ? UI.pill('Done', 'success', 'check') : UI.pill(s.hint, 'neutral');
      return h('li', null, h('a', { class: 'b-step' + (s.id === cur ? ' is-current' : '') + (done ? ' is-done' : ''), href: '#/teacher/review/' + ex.id + '/' + s.id, 'aria-current': s.id === cur ? 'step' : null },
        h('span', { class: 'b-step__num' }, done ? icon('check', 14) : String(i + 1)), h('span', { class: 'b-step__label' }, s.label), pill));
    }));
  }
  /* The last step lists anything still open, with a link to its step. */
  function openList(ex, steps) {
    const open = steps.filter(s => !s.final && s.open);
    if (!open.length) return null;
    return h('div', { class: 'callout callout--recheck', style: { padding: '12px 14px' } }, h('span', { style: { color: 'var(--recheck-fg)' } }, icon('alert', 20)),
      h('div', { class: 'stack-sm' }, h('strong', { class: 'small' }, 'Still to do first:'),
        h('div', { class: 'row row--wrap' }, open.map(s => h('a', { class: 'todo__item' + (s.kind === 'recheck' ? ' todo__item--recheck' : ''), href: '#/teacher/review/' + ex.id + '/' + s.id },
          icon('arrow-left', 16), s.label + ' · ' + s.open + (s.kind === 'recheck' ? ' to re-check' : ' to decide'))))));
  }
  function releaseStep(ex, steps) {
    const first = T.firstName(ex.studentId); const ready = !steps.some(s => !s.final && s.open);
    return h('div', { class: 'b-final' }, UI.card(null, h('h2', null, ready ? 'Ready to release' : 'Almost ready to release'), openList(ex, steps),
      h('p', { class: 'secondary' }, 'When you release, ' + first + ' is notified and sees:'),
      h('ul', { class: 'stack-sm', style: { listStyle: 'none', padding: 0, margin: 0 } }, releaseItems(ex).map(([ic, l]) => h('li', { class: 'row' }, h('span', { style: { color: 'var(--text-brand)' } }, icon(ic, 20)), l))),
      h('div', { class: 'callout callout--info', style: { padding: '10px 14px' } }, icon('info', 18), h('span', { class: 'small secondary' }, 'You can still correct anything later. If a released grade changes, ' + first + ' sees a short note that you approve first.'))));
  }
  function notifyStep(ex, steps) {
    const first = T.firstName(ex.studentId); const before = ex.released; const total = T.total(ex); const max = before.max;
    const changed = before.questions.filter(bq => finalMark(ex.marks[bq.q]) !== bq.mark);
    if (T.noteDraft[ex.id] == null) T.noteDraft[ex.id] = A.draftNote(ex.id);
    const ta = h('textarea', { class: 'textarea', rows: '4', 'aria-label': 'Note to ' + first, onInput: e => { T.noteDraft[ex.id] = e.target.value; } }, T.noteDraft[ex.id]);
    return h('div', { class: 'b-final' }, UI.card(null, h('h2', null, 'Tell ' + first + ' what changed'), openList(ex, steps),
      h('div', { class: 'row row--wrap' }, changed.map(bq => h('div', { class: 'stat' }, h('span', { class: 'small secondary' }, 'Question ' + bq.q), h('strong', null, bq.mark + ' → ' + finalMark(ex.marks[bq.q]) + ' points'))),
        h('div', { class: 'stat' }, h('span', { class: 'small secondary' }, 'Total'), h('strong', null, before.score + ' → ' + total + ' (' + before.pct + '% → ' + UI.pct(total, max) + '%)'))),
      h('div', { class: 'row' }, h('span', { class: 'field__label' }, 'Note to ' + first), UI.chip('AI suggestion')), ta,
      h('p', { class: 'small muted' }, 'Written in simple words for a Grade 4 student. You can edit it. The parent is told too.')));
  }
  function guidedBar(ex, steps, cur) {
    const t = store.state.templates[ex.templateId]; const total = T.total(ex); const first = T.firstName(ex.studentId);
    const i = steps.findIndex(s => s.id === cur); const prev = steps[i - 1]; const next = steps[i + 1];
    const ready = !steps.some(s => !s.final && s.open);
    const bar = h('div', { class: 'total-bar' },
      h('div', { class: 'grow' }, h('span', { class: 'small secondary', style: { fontWeight: 600 } }, 'Total and final mark'),
        h('div', { class: 'row' }, h('strong', { style: { fontSize: 'var(--fs-h2)' } }, total + ' / ' + t.max), h('span', { class: 'secondary' }, '(' + UI.pct(total, t.max) + '%)'),
          ex.released && total !== ex.released.score ? UI.pill('was ' + ex.released.score + ' / ' + t.max, 'recheck', 'refresh') : null)),
      h('span', { class: 'small secondary', style: { flex: '1 1 auto', textAlign: 'right' } }, i >= 0 ? 'Step ' + (i + 1) + ' of ' + steps.length : ''));
    if (prev) bar.appendChild(UI.button({ label: 'Back', icon: 'arrow-left', variant: 'ghost', href: '#/teacher/review/' + ex.id + '/' + prev.id }));
    if (i < 0) bar.appendChild(UI.button({ label: 'Back to the review', icon: 'arrow-left', variant: 'secondary', href: '#/teacher/review/' + ex.id }));
    else if (next) bar.appendChild(UI.button({ label: 'Next: ' + next.label, icon: 'arrow-right', href: '#/teacher/review/' + ex.id + '/' + next.id }));
    else if (ex.stage === 'graded') bar.appendChild(UI.button({ label: 'Release results to ' + first, icon: 'send', disabled: !ready || !A.canRelease(ex.id).ok,
      onClick: () => { if (T.done(A.release(ex.id), 'Results released to ' + first + '.', false)) { T.lastAction = { examId: ex.id, label: 'Released just now' }; UI.go('#/teacher/home'); } } }));
    else bar.appendChild(UI.button({ label: 'Approve and send note', icon: 'send', disabled: !ready,
      onClick: () => { const r = A.approveNote(ex.id, T.noteDraft[ex.id]); if (T.done(r, 'Note sent to ' + first + '. The results now show what changed.', false)) { delete T.noteDraft[ex.id]; T.lastAction = { examId: ex.id, label: 'Note sent just now' }; UI.go('#/teacher/home'); } } }));
    return bar;
  }
  function guidedPage(ex, stepParam, page) {
    const steps = guidedSteps(ex);
    const firstOpen = steps.find(s => !s.final && s.open);
    const cur = stepParam === 'history' ? 'history' : steps.some(s => s.id === stepParam) ? stepParam : (ex.stage === 'recheck' && firstOpen ? firstOpen.id : steps[0].id);
    if (cur !== 'questions' && cur !== 'history' && ex.stage === 'graded') { T.visited[ex.id] = { questions: true }; steps[0].look = false; }
    page.appendChild(h('div', { class: 'row row--wrap', style: { justifyContent: 'space-between', alignItems: 'end' } },
      h('span', { class: 'small secondary', style: { fontWeight: 600 } }, ex.stage === 'recheck' ? 'Second look in ' + steps.length + ' steps' : 'Review in ' + steps.length + ' steps'),
      ex.corrections.length ? h('a', { class: 'link-btn row', href: '#/teacher/review/' + ex.id + '/history' }, icon('clock', 16), 'Correction history (' + ex.corrections.length + ')') : null));
    page.appendChild(stepper(ex, steps, cur));
    const s = steps.find(x => x.id === cur);
    let body;
    if (cur === 'history') body = T.reviewTabs.history(ex);
    else if (cur === 'questions') body = T.reviewTabs.questions(ex, { noSide: true });
    else if (cur === 'gaps') body = T.reviewTabs.gaps(ex);
    else if (cur === 'feedback') body = h('div', { class: 'b-final' }, T.reviewSide(ex));
    else if (cur === 'release') body = releaseStep(ex, steps);
    else body = notifyStep(ex, steps);
    page.appendChild(h('div', { role: 'region', 'aria-label': s ? s.label : 'Correction history' }, body));
    page.appendChild(guidedBar(ex, steps, cur));
    return page;
  }

  UI.route('teacher/review', {
    role: 'teacher', title: 'Grade review',
    render(param) {
      const [examId, tabParam] = (param || '').split('/');
      const ex = store.views.exam(examId);
      const page = h('main', { class: 'page' }, UI.backLink('#/teacher/home', 'Back to Home'));
      if (!ex || !ex.marks) {
        page.appendChild(UI.card(null, h('h2', null, ex ? 'Not graded yet' : 'Exam not found'), h('p', { class: 'secondary' }, ex ? 'Verify the extracted text first.' : 'It may have been removed when the demo was reset.'),
          ex ? UI.button({ label: 'Verify text', icon: 'arrow-right', href: '#/teacher/verify/' + ex.id }) : null));
        return page;
      }
      const t = store.state.templates[ex.templateId];
      const openMarks = Object.values(ex.marks).filter(m => m.recheck).length; const openGaps = ex.gaps.filter(g => g.recheck).length;
      const undecided = ex.gaps.filter(g => g.status === 'suggested').length;
      const tab = ['questions', 'gaps', 'history'].includes(tabParam) ? tabParam : (openMarks || !openGaps ? 'questions' : 'gaps');

      page.appendChild(h('div', { class: 'page__head' }, h('div', null, h('h1', null, 'Grade review'),
        h('p', { class: 'secondary' }, T.studentName(ex.studentId) + ' · ' + t.subject + ' · ' + t.title + (ex.releasedAt ? ' · Released ' + UI.day(ex.releasedAt) : ''))),
        UI.chip(ex.stage === 'released' ? 'Reviewed' : ex.stage === 'recheck' || openMarks + openGaps ? 'Re-check needed' : 'To review', true)));
      /* Design B: during a re-check after release, "Release to student" shows as done (Omar already has his results) and a "Second look" step is current. */
      page.appendChild(UI.isB && ex.stage === 'recheck' ? T.workflow(5, 'Second look: re-check and notify') : T.workflow(ex.stage === 'released' ? 5 : 3));

      if (UI.isB && ex.stage !== 'released') return guidedPage(ex, tabParam, page);   // Design B: guided review

      const badge = { questions: openMarks ? [openMarks + ' to re-check', 'recheck'] : null,
        gaps: openGaps ? [openGaps + ' to re-check', 'recheck'] : undecided ? [undecided + ' to decide', 'brand'] : ex.gaps.length ? ['Decided', 'success'] : null,
        history: ex.corrections.length ? [UI.plural(ex.corrections.length, 'change'), 'neutral'] : null };
      page.appendChild(h('div', { class: 'tabs', role: 'tablist' }, [['questions', 'Questions'], ['gaps', 'Gaps and flags'], ['history', 'History']].map(([id, label]) =>
        h('a', { class: 'tab', role: 'tab', 'aria-selected': String(tab === id), href: '#/teacher/review/' + ex.id + '/' + id }, label, badge[id] ? UI.pill(badge[id][0], badge[id][1]) : null))));

      page.appendChild(h('div', { role: 'tabpanel' }, T.reviewTabs[tab](ex)));
      page.appendChild(bottomBar(ex));
      return page;
    }
  });
})();
