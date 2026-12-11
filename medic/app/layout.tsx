import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import '../src/index.css';
import { TombolKeluar } from '../components/TombolKeluar';
import { NavLink } from '../src/components/NavLink';

const navigationLinks = [
  { href: '/', label: 'Workspace' },
  { href: '/clinical-tools', label: 'Clinical tools' },
  { href: '/about', label: 'About' },
  { href: '/masuk', label: 'Login' },
];

export const metadata: Metadata = {
  title: 'AegisMed AI — Clinical Decision Support System',
  description: 'Clinical decision support for differential diagnosis, rare disease exploration, and antibiotic stewardship.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-slate-800 bg-[#050819]">
          <nav aria-label="Main navigation" className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
            <div className="flex gap-2">
              {navigationLinks.map(({ href, label }) => (
                <Suspense
                  key={href}
                  fallback={(
                    <Link
                      href={href}
                      className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                    >
                      {label}
                    </Link>
                  )}
                >
                  <NavLink href={href} label={label} />
                </Suspense>
              ))}
            </div>
            <TombolKeluar />
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
