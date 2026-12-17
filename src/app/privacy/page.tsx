// Public page (no sign-in): Google requires a home page and privacy policy before the OAuth app can be published.
export const metadata = { title: "Privacy | OrderGate" };

export default function Privacy() {
  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: 24, lineHeight: 1.6 }}>
      <h1>OrderGate privacy policy</h1>
      <p>OrderGate is a university course project (CSE471) that helps a garment factory decide whether to accept, decline or counter a buyer enquiry.</p>
      <h2>Google account access</h2>
      <p>Only the project owner connects a Google account. OrderGate uses that access to send its own alert emails from the owner&apos;s Gmail and to add report tabs to one spreadsheet chosen by the owner. It does not read emails, and Google data is not shared with or sold to anyone.</p>
      <h2>Data stored</h2>
      <p>The application stores the demonstration data entered in it and the names and work emails of its user accounts.</p>
      <h2>Contact and removal</h2>
      <p>Open an issue on the <a href="https://github.com/moshfiqamin/Project_ordergate">project repository</a>. The owner can revoke Google access at any time from their Google account.</p>
    </main>
  );
}
