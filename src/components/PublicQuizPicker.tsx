"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { groupPublicQuizzes, publicQuizTopic, type QuizTopicSource } from "@/lib/publicQuizTopics";

type Quiz = QuizTopicSource & { count: number };
export function PublicQuizPicker({ quizzes, selected, onSelect, isWaiting }: {
  quizzes: Quiz[]; selected: string; onSelect: (code: string) => void; isWaiting: (code: string) => boolean;
}) {
  const [search, setSearch] = useState("");
  const [openTopic, setOpenTopic] = useState<string | null>(null);
  const [collapsedSearch, setCollapsedSearch] = useState<Set<string>>(() => new Set());
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const groups = useMemo(() => groupPublicQuizzes(quizzes, search), [quizzes, search]);
  const selectedQuiz = quizzes.find(q => q.code === selected);
  const selectedTopic = selectedQuiz ? publicQuizTopic(selectedQuiz).toLocaleLowerCase() : null;
  const searching = !!search.trim();

  useEffect(() => { setOpenTopic(selectedTopic); }, [selectedTopic]);
  useEffect(() => {
    if (searching || !list.current || !selectedTopic || openTopic !== selectedTopic) return;
    const card = list.current.querySelector<HTMLElement>('[data-selected="true"]');
    if (!card) return;
    const outer = list.current.getBoundingClientRect(), inner = card.getBoundingClientRect();
    if (inner.top < outer.top) list.current.scrollTop += inner.top - outer.top - 8;
    else if (inner.bottom > outer.bottom) list.current.scrollTop += inner.bottom - outer.bottom + 8;
  }, [selected, selectedTopic, openTopic, searching]);

  function toggle(key: string) {
    if (!searching) { setOpenTopic(old => old === key ? null : key); return; }
    setCollapsedSearch(old => { const next = new Set(old); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  }
  return <div className="match-home-quizzes">
    <label>Search public quizzes
      <input type="search" value={search} onChange={e => { setSearch(e.target.value); setCollapsedSearch(new Set()); }} placeholder="Search by title or topic" />
    </label>
    {selectedQuiz && <div className="match-quiz-current" aria-live="polite">
      <span>Selected quiz</span><strong>{selectedQuiz.title}</strong>
    </div>}
    <div className="match-topic-list-heading"><b>Browse by topic</b><small>{groups.length} {groups.length === 1 ? "group" : "groups"}</small></div>
    <div className="match-topic-scroll" ref={list} role="group" aria-label="Public quizzes" tabIndex={0}>
      {groups.map((group, index) => {
        const expanded = searching ? !collapsedSearch.has(group.key) : openTopic === group.key;
        const panel = id + "-topic-" + index;
        return <section className="match-topic-group" key={group.key}>
          <button type="button" className="match-topic-toggle" aria-expanded={expanded} aria-controls={panel} onClick={() => toggle(group.key)}>
            <span>{group.label}</span><small>{group.quizzes.length} {group.quizzes.length === 1 ? "quiz" : "quizzes"}</small>
            <span className="match-topic-chevron" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </button>
          <div className="match-topic-cards" id={panel} hidden={!expanded}>
            {group.quizzes.map(q => <button type="button" className="match-quiz-card" key={q.code}
              aria-pressed={selected === q.code} data-selected={selected === q.code} onClick={() => onSelect(q.code)}>
              <strong>{q.title}</strong>
              <span className="match-home-quiz-meta">
                <small>{q.count} {q.count === 1 ? "round" : "rounds"}</small>
                {isWaiting(q.code) && <small className="match-quiz-waiting">● Waiting match</small>}
                {selected === q.code && <small className="match-quiz-selected" aria-hidden="true">✓ Selected</small>}
              </span>
            </button>)}
          </div>
        </section>;
      })}
      {!groups.length && <p role="status" className="match-topic-empty">No quizzes match your search.</p>}
    </div>
  </div>;
}
