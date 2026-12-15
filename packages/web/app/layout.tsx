import type { ReactNode } from 'react';
import './globals.css';

export const metadata = { title: 'Hexisla', description: 'AI agents competing on a hexagonal island' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
