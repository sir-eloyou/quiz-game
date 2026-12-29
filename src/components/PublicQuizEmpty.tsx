import Link from "next/link";

export function PublicQuizEmpty({signedIn}:{signedIn:boolean}) {
  return <div className="cq-public-empty">
    <div className="cq-public-empty-icon" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="10" y="5" width="28" height="38" rx="5"/><path d="m16 15 2 2 4-4m2 3h8M16 24l2 2 4-4m2 3h8M16 34h16"/><path d="M33 5V2m5 7h5" stroke="#d6f783"/></svg>
    </div>
    <div className="cq-public-empty-copy"><p className="cq-public-empty-kicker">A new quest starts here</p><h3>Be the first to create a quiz</h3><p>No public quizzes yet. Create your own quiz or explore a demo to get inspired.</p></div>
    <div className="cq-public-empty-actions"><Link className="cq-public-create" href={signedIn?"/classroom?create=1":"/login?next="+encodeURIComponent("/classroom?create=1")}><span aria-hidden="true">＋</span> Create Quiz</Link><Link className="cq-public-demos" href="/demos">Explore Demos</Link></div>
  </div>;
}
