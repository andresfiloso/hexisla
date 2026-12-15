import type { ReactNode } from 'react';
import './globals.css';

export const metadata = { title: 'Hexisla', description: 'Agentes de IA compitiendo en una isla de hexágonos' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
