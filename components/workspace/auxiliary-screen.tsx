'use client';

import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Settings,
  CircleHelp,
  Info,
  UserRound,
  CircleCheck,
} from 'lucide-react';
import { useAccount } from './account-provider';

export function SchoolScreen() {
  return (
    <section className="auxiliary-screen">
      <div className="page-heading">
        <p className="eyebrow">시험 범위 자료 준비</p>
        <h1>내신 대비</h1>
        <p>학교별 시험 범위 자료를 모아 내신 준비를 시작하세요.</p>
      </div>
      <div className="service-note" data-status>
        <Info size={22} aria-hidden="true" />
        <div>
          <h2>학교 프로젝트 기능을 준비하고 있습니다.</h2>
          <p>
            지금은 자료함에 시험 범위 자료를 등록하고 검토할 수 있습니다. 학교별 프로젝트와 대량
            생성은 아직 제공하지 않습니다.
          </p>
        </div>
      </div>
      <div className="page-primary-row">
        <p>사용 권한이 있는 자료를 준비해 주세요.</p>
        <Link className="primary-link" data-primary href="/references">
          자료함 열기
          <ArrowRight size={18} />
        </Link>
      </div>
    </section>
  );
}

export function MoreScreen() {
  return (
    <section className="auxiliary-screen">
      <div className="page-heading">
        <h1>더보기</h1>
        <p>두 모드에서 함께 사용하는 메뉴입니다.</p>
      </div>
      <div className="more-links">
        {[
          { href: '/references', title: '자료함', detail: '자료 등록과 문단 검토', icon: BookOpen },
          { href: '/settings', title: '설정', detail: '계정과 사용 상태 확인', icon: Settings },
          { href: '/guide', title: '이용 안내', detail: '작성·검토·출력 방법', icon: CircleHelp },
        ].map((item) => (
          <Link key={item.href} href={item.href} aria-label={item.title}>
            <item.icon size={22} aria-hidden="true" />
            <div>
              <strong>{item.title}</strong>
              <span>{item.detail}</span>
            </div>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        ))}
      </div>
      <div className="page-primary-row">
        <Link className="primary-link" data-primary href="/references">
          자료함 열기
          <ArrowRight size={18} />
        </Link>
      </div>
    </section>
  );
}

export function SettingsScreen() {
  const { signedIn, email, ready } = useAccount();
  return (
    <section className="auxiliary-screen">
      <div className="page-heading">
        <h1>설정</h1>
        <p>현재 계정과 사용할 수 있는 기능을 확인하세요.</p>
      </div>
      <dl className="settings-details">
        <div>
          <dt>
            <UserRound size={20} aria-hidden="true" />
            계정
          </dt>
          <dd>{signedIn ? email : '로그인하지 않았습니다.'}</dd>
        </div>
        <div data-status>
          <dt>
            <CircleCheck size={20} aria-hidden="true" />
            사용 상태
          </dt>
          <dd>
            {ready
              ? '문항 생성을 사용할 수 있습니다.'
              : '예시 시험지의 편집과 PDF 출력을 사용할 수 있습니다.'}
          </dd>
        </div>
      </dl>
      <div className="page-primary-row">
        <Link className="secondary-link" href="/settings/layouts">
          시험지 양식 가져오기
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <Link className="primary-link" data-primary href="/">
          홈으로
          <ArrowRight size={18} />
        </Link>
      </div>
    </section>
  );
}
