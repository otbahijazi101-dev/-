'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type StudioTab = { href: string; label: string };

export function StudioTabs({ items }: { items: StudioTab[] }) {
  const pathname = usePathname();
  return (
    <nav className="studio-tabs" aria-label="أقسام الاستوديو">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link key={item.href} href={item.href} className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
