import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Gridmind Arena',
  description: 'A local AI playground for tic-tac-toe. Play or watch two Ollama agents compete.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
