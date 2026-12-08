"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="error-page">
      <div className="card">
        <h1>A little hiccup.</h1>
        <p>We couldn’t load your wallet. Please try again.</p>
        <button className="glossy pink" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
