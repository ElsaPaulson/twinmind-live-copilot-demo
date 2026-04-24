import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Live Meeting Copilot',
  description: 'TwinMind-style live suggestions prototype using Groq.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
