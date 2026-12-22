import React, { useEffect, useMemo, useState } from 'react';
import { renderCachedKatex } from './MathFormula.jsx';
import { KB_MODULES } from './knowledge-data.js';
import './knowledge-base.css';

const STORAGE_KEY = 'ncdtl-kb-v1';
const loadProgress = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      mastered: Array.isArray(raw.mastered) ? raw.mastered : [],
      bestQuiz: raw.bestQuiz && typeof raw.bestQuiz === 'object' ? raw.bestQuiz : {},
    };
  } catch {
    return { mastered: [], bestQuiz: {} };
  }
};

const katexHtml = (tex) => ({
  __html: renderCachedKatex(tex, { displayMode: true, throwOnError: false, output: 'html' }),
});

export default function KnowledgeBase({ initialModule = 'all' }) {
  const [selectedMod, setSelectedMod] = useState(initialModule);
  const [tab, setTab] = useState('formulas');
  const [progress, setProgress] = useState(loadProgress);

  // Flashcards state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);

  // Quiz state
  const [answers, setAnswers] = useState({});
  const [retryMissedOnly, setRetryMissedOnly] = useState(false);

  // Definitions search
  const [defQuery, setDefQuery] = useState('');

  useEffect(() => {
    setSelectedMod(initialModule);
    setCardIdx(0);
    setFlipped(false);
    setAnswers({});
    setRetryMissedOnly(false);
  }, [initialModule]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {}
  }, [progress]);

  const activeModules = useMemo(() => (
    selectedMod === 'all' ? KB_MODULES : KB_MODULES.filter((m) => m.id === Number(selectedMod))
  ), [selectedMod]);

  const allFormulas = useMemo(() => activeModules.flatMap((m) => m.formulas.map((f) => ({ ...f, mod: m }))), [activeModules]);
  const allCards = useMemo(() => {
    const raw = activeModules.flatMap((m) => m.flashcards.map((c) => ({ ...c, mod: m })));
    return onlyUnmastered ? raw.filter((c) => !progress.mastered.includes(c.id)) : raw;
  }, [activeModules, onlyUnmastered, progress.mastered]);

  const allQuiz = useMemo(() => {
    const raw = activeModules.flatMap((m) => m.quiz.map((q) => ({ ...q, mod: m })));
    return retryMissedOnly ? raw.filter((q) => answers[q.id] !== undefined && answers[q.id] !== q.ans) : raw;
  }, [activeModules, retryMissedOnly, answers]);

  const allLabs = useMemo(() => activeModules.flatMap((m) => m.labs.map((l) => ({ ...l, mod: m }))), [activeModules]);
  const allDefs = useMemo(() => {
    const q = defQuery.trim().toLowerCase();
    const raw = activeModules.flatMap((m) => (m.definitions ?? []).map((d) => ({ ...d, mod: m })));
    return q ? raw.filter((d) => `${d.term} ${d.symbol} ${d.source} ${d.def}`.toLowerCase().includes(q)) : raw;
  }, [activeModules, defQuery]);
  const totalDefsInScope = useMemo(() => activeModules.reduce((s, m) => s + (m.definitions?.length ?? 0), 0), [activeModules]);

  const totalCardsAll = KB_MODULES.reduce((s, m) => s + m.flashcards.length, 0);
  const masteredCount = progress.mastered.length;

  const answeredCount = allQuiz.filter((q) => answers[q.id] !== undefined).length;
  const correctCount = allQuiz.filter((q) => answers[q.id] === q.ans).length;

  const toggleMaster = (id, markMastered) => {
    setProgress((p) => {
      const set = new Set(p.mastered);
      if (markMastered) set.add(id);
      else set.delete(id);
      return { ...p, mastered: [...set] };
    });
    setFlipped(false);
    setCardIdx((i) => (allCards.length > 1 ? (i + 1) % allCards.length : 0));
  };

  const selectAnswer = (q, optIdx) => {
    if (answers[q.id] !== undefined) return;
    const next = { ...answers, [q.id]: optIdx };
    setAnswers(next);
    const key = String(selectedMod);
    const modQuestions = activeModules.flatMap((m) => m.quiz);
    const score = modQuestions.filter((item) => next[item.id] === item.ans).length;
    setProgress((p) => ({
      ...p,
      bestQuiz: {
        ...p.bestQuiz,
        [key]: Math.max(p.bestQuiz[key] ?? 0, score),
      },
    }));
  };

  const safeCardIdx = allCards.length ? cardIdx % allCards.length : 0;
  const currentCard = allCards[safeCardIdx];
  const bestKey = String(selectedMod);
  const totalModQuiz = activeModules.reduce((s, m) => s + m.quiz.length, 0);

  return (
    <article className="kb-shell" aria-labelledby="kb-title">
      <header className="kb-hero">
        <div>
          <div className="kicker">NCDTL · LEARNING &amp; REVISION REFERENCE</div>
          <h1 id="kb-title">Mission Knowledge Base</h1>
          <p>
            Concise formula sheet, interactive flashcards, self-test questions, and hands-on simulator mini-labs — grounded directly in the NCDTL models and kept cleanly out of the way of your workspaces.
          </p>
        </div>
        <div className="kb-stats">
          <div>
            <span>Flashcards Mastered</span>
            <strong>{masteredCount} / {totalCardsAll}</strong>
          </div>
          <div>
            <span>Best Quiz Score</span>
            <strong>{progress.bestQuiz[bestKey] ?? 0} / {totalModQuiz}</strong>
          </div>
        </div>
      </header>

      <div className="kb-filter-bar" role="group" aria-label="Filter by module">
        <button
          type="button"
          className={selectedMod === 'all' ? 'active' : ''}
          onClick={() => { setSelectedMod('all'); setCardIdx(0); setFlipped(false); setAnswers({}); setRetryMissedOnly(false); }}
        >
          All modules
        </button>
        {KB_MODULES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={Number(selectedMod) === m.id ? 'active' : ''}
            onClick={() => { setSelectedMod(m.id); setCardIdx(0); setFlipped(false); setAnswers({}); setRetryMissedOnly(false); }}
          >
            {m.code} · {m.title}
          </button>
        ))}
      </div>

      <nav className="kb-tabs" role="tablist" aria-label="Knowledge base views">
        {[
          ['formulas', `01 · Formula Sheet (${allFormulas.length})`],
          ['flashcards', `02 · Flip Flashcards (${allCards.length})`],
          ['quiz', `03 · Self-Test Quiz (${allQuiz.length})`],
          ['labs', `04 · What-If Mini-Labs (${allLabs.length})`],
          ['defs', `05 · Definitions (${totalDefsInScope})`],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'formulas' && (
        <section className="kb-formula-grid" aria-label="Key equations">
          {allFormulas.map((f) => (
            <div className="kb-card" key={`${f.mod.id}-${f.title}`}>
              <div className="kb-card-head">
                <span className="kb-pill">Module {f.mod.code}</span>
                <h3>{f.title}</h3>
              </div>
              <div className="kb-math" dangerouslySetInnerHTML={katexHtml(f.tex)} />
              <div className="kb-meta">
                <p><strong>Units:</strong> {f.units}</p>
                <p><strong>Typical 1U:</strong> {f.typical}</p>
              </div>
              <p className="kb-trap"><strong>Watch out:</strong> {f.trap}</p>
            </div>
          ))}
        </section>
      )}

      {tab === 'flashcards' && (
        <section className="kb-flash-wrap" aria-label="Interactive flashcards">
          <div className="kb-flash-controls">
            <label>
              <input
                type="checkbox"
                checked={onlyUnmastered}
                onChange={(e) => { setOnlyUnmastered(e.target.checked); setCardIdx(0); setFlipped(false); }}
              />{' '}
              Review unmastered only
            </label>
            <button
              type="button"
              onClick={() => { setProgress((p) => ({ ...p, mastered: [] })); setCardIdx(0); setFlipped(false); }}
            >
              Reset mastery
            </button>
          </div>

          {currentCard ? (
            <>
              <button
                type="button"
                className={`kb-flashcard ${flipped ? 'is-flipped' : ''}`}
                onClick={() => setFlipped((f) => !f)}
                aria-label={flipped ? 'Show question' : 'Reveal answer'}
              >
                <span className="kb-flashcard-inner">
                  <span className="kb-face kb-front">
                    <span className="kb-card-head">
                      <span className="kb-pill">Module {currentCard.mod.code} · {currentCard.tag}</span>
                      <span className="kb-counter">{safeCardIdx + 1} / {allCards.length}</span>
                    </span>
                    <span className="kb-prompt">{currentCard.q}</span>
                    <small>Click card to flip →</small>
                  </span>
                  <span className="kb-face kb-back">
                    <span className="kb-card-head">
                      <span className="kb-pill ok">Answer</span>
                      <span className="kb-counter">{currentCard.tag}</span>
                    </span>
                    <span className="kb-answer">{currentCard.a}</span>
                    <small>Click to flip back</small>
                  </span>
                </span>
              </button>

              <div className="kb-flash-actions">
                <button type="button" onClick={() => { setFlipped(false); setCardIdx((i) => (i - 1 + allCards.length) % allCards.length); }}>
                  ← Previous
                </button>
                <button type="button" className="kb-btn-warn" onClick={() => toggleMaster(currentCard.id, false)}>
                  Review again
                </button>
                <button type="button" className="kb-btn-ok" onClick={() => toggleMaster(currentCard.id, true)}>
                  Got it ✓
                </button>
                <button type="button" onClick={() => { setFlipped(false); setCardIdx((i) => (i + 1) % allCards.length); }}>
                  Next →
                </button>
              </div>
            </>
          ) : (
            <div className="kb-card" style={{ textAlign: 'center', padding: '2rem' }}>
              <h3>All cards in this filter are mastered</h3>
              <p>Uncheck “Review unmastered only” or reset mastery to practice again.</p>
            </div>
          )}
        </section>
      )}

      {tab === 'quiz' && (
        <section className="kb-quiz-wrap" aria-label="Self-test quiz">
          <div className="kb-quiz-bar">
            <span>
              Answered <strong>{answeredCount}/{allQuiz.length}</strong> · Score <strong>{correctCount}/{allQuiz.length}</strong>
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {answeredCount > 0 && correctCount < allQuiz.length && (
                <button type="button" onClick={() => setRetryMissedOnly(true)}>Filter missed</button>
              )}
              <button type="button" onClick={() => { setAnswers({}); setRetryMissedOnly(false); }}>Reset quiz</button>
            </div>
          </div>

          <div className="kb-quiz-list">
            {allQuiz.map((q, idx) => {
              const picked = answers[q.id];
              const done = picked !== undefined;
              return (
                <div className="kb-card" key={q.id}>
                  <div className="kb-card-head">
                    <span className="kb-pill">Q{idx + 1} · Module {q.mod.code}</span>
                    {done && (
                      <span className={`kb-pill ${picked === q.ans ? 'ok' : 'bad'}`}>
                        {picked === q.ans ? 'Correct' : 'Review'}
                      </span>
                    )}
                  </div>
                  <p className="kb-q-text">{q.q}</p>
                  <div className="kb-options">
                    {q.options.map((opt, oi) => {
                      const cls = !done
                        ? ''
                        : oi === q.ans
                          ? 'is-correct'
                          : oi === picked
                            ? 'is-wrong'
                            : 'is-muted';
                      return (
                        <button key={opt} type="button" className={cls} disabled={done} onClick={() => selectAnswer(q, oi)}>
                          <b>{String.fromCharCode(65 + oi)}.</b> {opt}
                        </button>
                      );
                    })}
                  </div>
                  {done && <p className="kb-why"><strong>Explanation:</strong> {q.why}</p>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'labs' && (
        <section className="kb-formula-grid" aria-label="Hands-on what-if mini-labs">
          {allLabs.map((l) => (
            <div className="kb-card" key={`${l.mod.id}-${l.title}`}>
              <div className="kb-card-head">
                <span className="kb-pill">Module {l.mod.code} · Mini-Lab</span>
                <h3>{l.title}</h3>
              </div>
              <p style={{ margin: 0, color: '#c4d8e7', fontSize: 13.5 }}>{l.goal}</p>
              <ol className="kb-steps">
                {l.steps.map((st) => <li key={st}>{st}</li>)}
              </ol>
              <p className="kb-trap"><strong>What to observe:</strong> {l.expect}</p>
              <a className="kb-launch" href={l.href}>Open simulator →</a>
            </div>
          ))}
        </section>
      )}

      {tab === 'defs' && (
        <section className="kb-quiz-wrap" aria-label="Lecture definitions glossary">
          <div className="kb-def-bar">
            <input
              type="search"
              className="kb-search"
              value={defQuery}
              onChange={(e) => setDefQuery(e.target.value)}
              placeholder="Search definitions, symbols, or doc IDs (e.g. RAAN, EIRP, V&V, D06-A)…"
              aria-label="Search definitions"
            />
            {defQuery && <button type="button" onClick={() => setDefQuery('')}>Clear</button>}
            <span className="kb-counter">{allDefs.length} / {totalDefsInScope} shown</span>
          </div>
          {allDefs.length ? (
            <div className="kb-def-grid">
              {allDefs.map((d) => (
                <div className="kb-def-card" key={`${d.mod.id}-${d.term}`}>
                  <div className="kb-card-head">
                    <span className="kb-pill">M{d.mod.code} · {d.source}</span>
                    {d.symbol !== '—' && <code className="kb-symbol">{d.symbol}</code>}
                  </div>
                  <h3>{d.term}</h3>
                  <p>{d.def}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="kb-card" style={{ textAlign: 'center', padding: '1.5rem' }}>
              <p style={{ margin: 0 }}>No definitions match “{defQuery}”.</p>
            </div>
          )}
        </section>
      )}
    </article>
  );
}
