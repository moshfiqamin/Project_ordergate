// Shown inside the app shell (sidebar stays put) the moment a link is clicked, while the next page loads.
export default function Loading() {
  return (
    <div className="og-stack-16" aria-busy="true" aria-label="Loading">
      <div className="og-skeleton" style={{ height: 32, width: 260 }} />
      <div className="og-skeleton" style={{ height: 16, width: 420, maxWidth: "100%" }} />
      <div className="og-skeleton" style={{ height: 340 }} />
    </div>
  );
}
