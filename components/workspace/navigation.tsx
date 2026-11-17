'use client';

import Link from 'next/link';
import { BookOpen, Home, FileText, School, FolderOpen, Settings } from 'lucide-react';
import type { ViewName } from './routes';
import { MobileNavigation } from './mobile-navigation';

export function Navigation({ view }: { view: ViewName }) {
  const active = view === 'review' ? 'saved' : view;
  return (
    <>
      <aside className="desktop-sidebar">
        <Link className="app-brand" href="/" aria-label="모고모고 홈">
          <BookOpen size={27} aria-hidden="true" />
          모고모고
        </Link>
        <nav aria-label="주 메뉴">
          <div className="desktop-nav-items">
            {[
              { id: 'home', href: '/', label: '홈', icon: Home },
              { id: 'create', href: '/mock/new', label: '모의고사', icon: FileText },
              { id: 'school', href: '/school', label: '내신 대비', icon: School },
              { id: 'saved', href: '/exams', label: '내 시험지', icon: FolderOpen },
              { id: 'references', href: '/references', label: '자료함', icon: BookOpen },
            ].map((item) => (
              <Link
                href={item.href}
                key={item.id}
                aria-current={active === item.id ? 'page' : undefined}
              >
                <item.icon size={21} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
          <Link
            className="desktop-settings"
            href="/settings"
            aria-current={active === 'settings' ? 'page' : undefined}
          >
            <Settings size={21} aria-hidden="true" />
            <span>설정</span>
          </Link>
        </nav>
      </aside>
      <MobileNavigation view={view} />
    </>
  );
}
