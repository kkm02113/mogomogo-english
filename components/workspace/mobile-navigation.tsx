'use client';

import Link from 'next/link';
import { Home, FileText, School, FolderOpen, Menu } from 'lucide-react';
import type { ViewName } from './routes';

export function MobileNavigation({ view }: { view: ViewName }) {
  const active =
    view === 'review'
      ? 'saved'
      : ['references', 'settings', 'guide'].includes(view)
        ? 'more'
        : view;
  return (
    <nav className="mobile-navigation" aria-label="하단 메뉴">
      {[
        { id: 'home', href: '/', label: '홈', icon: Home },
        { id: 'create', href: '/mock/new', label: '모의고사', icon: FileText },
        { id: 'school', href: '/school', label: '내신', icon: School },
        { id: 'saved', href: '/exams', label: '내 시험지', icon: FolderOpen },
        { id: 'more', href: '/more', label: '더보기', icon: Menu },
      ].map((item) => (
        <Link href={item.href} key={item.id} aria-current={active === item.id ? 'page' : undefined}>
          <item.icon size={21} aria-hidden="true" />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
