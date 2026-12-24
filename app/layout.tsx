import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Gridmind Arena',
  description: 'A local AI game lab for Tic-tac-toe, 2048, Tetris and Pong. Play yourself or watch Ollama agents compete and solve puzzles.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
