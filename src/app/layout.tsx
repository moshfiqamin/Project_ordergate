// Root layout: loads the global stylesheet and sets page metadata. No data fetching here.
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OrderGate",
  description: "Order feasibility and price-floor decisions for RMG factories",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
