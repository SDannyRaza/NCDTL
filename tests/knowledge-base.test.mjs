import test from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { KB_MODULES } from '../src/knowledge-data.js';

test('Mission Knowledge Base covers all 5 modules with formulas, flashcards, quiz, and labs', () => {
  assert.equal(KB_MODULES.length, 5);
  for (const mod of KB_MODULES) {
    assert.ok(mod.formulas.length >= 4, `Module ${mod.id} formulas`);
    assert.ok(mod.flashcards.length >= 4, `Module ${mod.id} flashcards`);
    assert.ok(mod.quiz.length >= 4, `Module ${mod.id} quiz`);
    assert.ok(mod.labs.length >= 2, `Module ${mod.id} labs`);
    assert.ok(mod.definitions.length >= 12, `Module ${mod.id} definitions`);
    for (const d of mod.definitions) {
      assert.ok(d.term.length > 1 && d.source.length > 1 && d.def.length > 15);
    }

    for (const f of mod.formulas) {
      const html = katex.renderToString(f.tex, { displayMode: true, throwOnError: true, output: 'html' });
      assert.ok(html.length > 0);
    }
    for (const q of mod.quiz) {
      assert.equal(q.options.length, 4);
      assert.ok(q.ans >= 0 && q.ans < 4);
      assert.ok(q.why.length > 10);
    }
  }
});
