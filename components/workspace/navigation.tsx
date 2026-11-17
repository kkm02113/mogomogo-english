'use client';
import type { ViewName } from './routes';
import Link from 'next/link';
import { BookOpen, Plus, FolderOpen, CircleHelp, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  useSidebar,
} from '@/components/ui/sidebar';

export function Navigation({
  view,
  onNavigate,
  onSettings,
  count,
}: {
  view: ViewName;
  onNavigate: (v: ViewName) => void;
  onSettings: () => void;
  count: number;
}) {
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar>
      <SidebarHeader>
        <Link className="brand" href="/" aria-label="모고모고 홈">
          <span className="brand-icon">
            <BookOpen size={24} />
          </span>
          <span>
            모고모고<small>선생님의 영어 출제 도우미</small>
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <div className="nav-label">나의 작업 공간</div>
        <SidebarMenu>
          {(
            [
              { id: 'create', label: '문제 만들기', icon: Plus },
              { id: 'saved', label: '내 시험지', icon: FolderOpen },
              { id: 'references', label: '교사 자료함', icon: BookOpen },
              { id: 'guide', label: '이용 안내', icon: CircleHelp },
            ] as const
          ).map((item) => (
            <SidebarMenuItem key={item.id}>
              <SidebarMenuButton
                className="nav-button"
                isActive={view === item.id || (item.id === 'create' && view === 'review')}
                onClick={() => {
                  onNavigate(item.id);
                  setOpenMobile(false);
                }}
              >
                <item.icon size={20} />
                <span>{item.label}</span>
                {item.id === 'saved' && <span className="nav-count">{count}</span>}
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
        <div className="sidebar-note">
          <span className="note-spark">✳</span>
          <strong>
            수업 준비는 가볍게,
            <br />
            선생님의 생각은 깊게.
          </strong>
          <p>
            지문 한 편으로 시작하는
            <br />
            나만의 영어 시험지.
          </p>
        </div>
      </SidebarContent>
      <SidebarFooter>
        <Button variant="ghost" className="settings-button" onClick={onSettings}>
          <Settings size={18} /> 사용 설정
        </Button>
        <div className="prototype-label">모고모고 · PROTOTYPE 0.1</div>
      </SidebarFooter>
    </Sidebar>
  );
}
