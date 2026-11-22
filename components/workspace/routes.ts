export type ViewName =
  | 'home'
  | 'create'
  | 'school'
  | 'review'
  | 'saved'
  | 'references'
  | 'guide'
  | 'more'
  | 'settings';

export const viewPaths = {
  home: '/',
  create: '/mock/new',
  school: '/school',
  saved: '/exams',
  references: '/references',
  guide: '/guide',
  more: '/more',
  settings: '/settings',
};

export const viewLabels: Record<ViewName, string> = {
  home: '홈',
  create: '모의고사',
  school: '내신 대비',
  review: '문항 검토',
  saved: '내 시험지',
  references: '자료함',
  guide: '이용 안내',
  more: '더보기',
  settings: '설정',
};

export const examPath = (id: string) => '/exams/' + encodeURIComponent(id);

export function pathView(pathname: string): ViewName {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/school')) return 'school';
  if (pathname === '/more') return 'more';
  if (pathname === '/settings' || pathname.startsWith('/settings/')) return 'settings';
  if (pathname === '/exams') return 'saved';
  if (pathname.startsWith('/exams/')) return 'review';
  if (pathname === '/references') return 'references';
  if (pathname === '/guide') return 'guide';
  return 'create';
}
