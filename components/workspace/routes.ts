export type ViewName = 'create' | 'review' | 'saved' | 'references' | 'guide';

export const viewPaths = {
  create: '/mock/new',
  saved: '/exams',
  references: '/references',
  guide: '/guide',
};

export const examPath = (id: string) => '/exams/' + encodeURIComponent(id);

export function pathView(pathname: string): ViewName {
  if (pathname === '/exams') return 'saved';
  if (pathname.startsWith('/exams/')) return 'review';
  if (pathname === '/references') return 'references';
  if (pathname === '/guide') return 'guide';
  return 'create';
}
