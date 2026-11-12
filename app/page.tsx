'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Plus,
  FolderOpen,
  CircleHelp,
  Settings,
  ArrowRight,
  FileText,
  Download,
  Check,
  Sparkles,
  Pencil,
  Trash2,
  LoaderCircle,
  ArrowLeft,
  Eye,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInset,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import {
  questionTypes,
  typeLabel,
  validQuestion,
  canExport,
  toExamView,
  readExamDraft,
  toExamV2,
  type Exam,
  type Question,
  type QuestionType,
} from '@/lib/exam';
import { samplePassage, createSampleExam } from '@/lib/sample';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { ReferenceLibrary } from '@/components/reference-library';
import { PassageUpload } from '@/components/passage-upload';
import { PassageResearch } from '@/components/passage-research';

type ViewName = 'create' | 'review' | 'saved' | 'references' | 'guide';
async function api(url: string, options?: RequestInit) {
  const res = await fetch(url, options);
  let data: {
    error?: string;
    aiReady: boolean;
    signedIn?: boolean;
    email?: string;
    exams: Exam[];
    exam: Exam;
  };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    throw new Error('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
  if (!res.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  if (data.exams) data.exams = data.exams.map(toExamView);
  if (data.exam) data.exam = toExamView(data.exam);
  return data;
}
const json = (value: unknown) => JSON.stringify(value);
function Navigation({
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
export default function Home() {
  const router = useRouter();
  const [view, setView] = useState<ViewName>('create');
  const [passage, setPassage] = useState('');
  const [passageFile, setPassageFile] = useState('');
  const [webSources, setWebSources] = useState<{ title: string; url: string }[]>([]);
  const [title, setTitle] = useState('');
  const [types, setTypes] = useState<QuestionType[]>(['order', 'grammar', 'topic']);
  const [difficulty, setDifficulty] = useState('보통');
  const [count, setCount] = useState('5');
  const [passageSession, setPassageSession] = useState(0);
  const [exam, setExam] = useState<Exam | null>(null);
  const [saved, setSaved] = useState<Exam[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [referenceNames, setReferenceNames] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState(false);
  const [preview, setPreview] = useState(false);
  const [answers, setAnswers] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState<Exam | null>(null);
  const loaded = useRef(false);
  const accountEpoch = useRef(0);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    const epoch = accountEpoch.current;
    queueMicrotask(() => {
      if (epoch !== accountEpoch.current) return;
      try {
        const draft = sessionStorage.getItem('mogo_draft');
        if (draft) {
          setExam(readExamDraft(JSON.parse(draft)));
          setView('review');
          sessionStorage.removeItem('mogo_draft');
        }
        const form = sessionStorage.getItem('mogo_form');
        if (form) {
          const value = JSON.parse(form) as {
            passage: string;
            title: string;
            types: QuestionType[];
            difficulty: string;
            count: string;
          };
          setPassage(value.passage);
          setTitle(value.title);
          setTypes(value.types);
          setDifficulty(value.difficulty);
          setCount(value.count);
          sessionStorage.removeItem('mogo_form');
        }
      } catch {}
    });
    api('/api/session')
      .then(async (data) => {
        if (epoch !== accountEpoch.current) return;
        setReady(data.aiReady);
        setSignedIn(!!data.signedIn);
        setEmail(data.email || '');
        setConnected(true);
        if (data.signedIn) {
          const result = await api('/api/exams');
          if (epoch === accountEpoch.current) setSaved(result.exams);
        }
      })
      .catch(() => {
        if (epoch === accountEpoch.current) setConnected(false);
      });
  }, []);
  const words = passage.trim() ? passage.trim().split(/\s+/).length : 0;
  const reviewed = exam?.questions.filter((q) => q.reviewed && validQuestion(q)).length || 0;
  const loadSample = () => {
    setWebSources([]);
    setExam(createSampleExam());
    setView('review');
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const context = (
      document as unknown as { modelContext?: { registerTool: (t: unknown, o: unknown) => void } }
    ).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    try {
      Promise.resolve(
        context.registerTool(
          {
            name: 'open_sample_exam',
            description:
              '미리 작성된 예시 시험지를 검토 화면에 엽니다. 저장하거나 AI를 호출하지 않습니다.',
            inputSchema: { type: 'object', properties: {}, additionalProperties: false },
            annotations: { readOnlyHint: false },
            execute: (input: unknown) => {
              if (!input || typeof input !== 'object' || Object.keys(input).length)
                throw new Error('입력값은 빈 객체여야 합니다.');
              loadSample();
              return { opened: true, sample: true, questionCount: 6 };
            },
          },
          { signal: lifecycle.signal },
        ),
      ).catch(() => {});
    } catch {}
    return () => lifecycle.abort();
  }, []);
  useEffect(() => {
    if (!signedIn || view !== 'review' || !exam?.generation) return;
    const epoch = accountEpoch.current;
    let active = true;
    fetch('/api/references')
      .then(
        (response) =>
          response.json() as Promise<{ documents?: { id: string; filename: string }[] }>,
      )
      .then((data) => {
        if (active && epoch === accountEpoch.current)
          setReferenceNames(
            Object.fromEntries((data.documents || []).map((item) => [item.id, item.filename])),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [signedIn, view, exam?.generation]);
  function updateQuestion(id: string, patch: Partial<Question>) {
    setExam((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) =>
              q.id === id ? { ...q, ...patch, reviewed: patch.reviewed ?? false } : q,
            ),
            qualityWarnings: prev.qualityWarnings?.map((w) =>
              w.questionId === id ? { ...w, acknowledgedAt: null } : w,
            ),
          }
        : prev,
    );
  }
  function goLogin() {
    if (exam) sessionStorage.setItem('mogo_draft', json(exam));
    sessionStorage.setItem('mogo_form', json({ passage, title, types, difficulty, count }));
    router.push('/login');
  }
  async function signOut() {
    const epoch = ++accountEpoch.current;
    try {
      const { error } = await getBrowserSupabase().auth.signOut();
      if (error) throw error;
      if (epoch !== accountEpoch.current) return;
      accountEpoch.current++;
      sessionStorage.removeItem('mogo_draft');
      sessionStorage.removeItem('mogo_form');
      setSignedIn(false);
      setEmail('');
      setSaved([]);
      setExam(null);
      setPassage('');
      setPassageFile('');
      setWebSources([]);
      setTitle('');
      setTypes(['order', 'grammar', 'topic']);
      setDifficulty('보통');
      setCount('5');
      setReferenceNames({});
      setView('create');
      setPreview(false);
      setAnswers(false);
      setDeleting(null);
      setSettings(false);
      setBusy(false);
      setSaving(false);
      setDownloading(false);
      toast.info('로그아웃했습니다.');
    } catch {
      if (epoch === accountEpoch.current) {
        setPassageSession((value) => value + 1);
        toast.error('로그아웃하지 못했습니다. 다시 시도해 주세요.');
      }
    }
  }
  async function generate() {
    if (!ready) {
      toast.info('AI 연결 전입니다. 예시 시험지로 편집과 PDF를 먼저 체험해 보세요.');
      return;
    }
    if (!signedIn) {
      goLogin();
      return;
    }
    if (words < 50 || !types.length || types.length > Number(count)) {
      toast.error('50단어 이상의 지문과 문항 수 이하의 유형을 선택해 주세요.');
      return;
    }
    const epoch = accountEpoch.current;
    setBusy(true);
    try {
      const data = await api('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: json({ passage, title, types, difficulty, count: Number(count), webSources }),
      });
      if (epoch !== accountEpoch.current) return;
      setExam(data.exam);
      setView('review');
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (epoch === accountEpoch.current) toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!exam) return;
    if (!signedIn) {
      goLogin();
      return;
    }
    const epoch = accountEpoch.current;
    setSaving(true);
    try {
      await api('/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: json({ exam: toExamV2(exam) }),
      });
      if (epoch !== accountEpoch.current) return;
      setSaved((prev) => [exam, ...prev.filter((e) => e.id !== exam.id)]);
      toast.success('내 시험지에 저장했습니다.');
    } catch (e) {
      if (epoch === accountEpoch.current) toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function remove() {
    if (!deleting) return;
    const epoch = accountEpoch.current;
    try {
      await api('/api/exams?id=' + encodeURIComponent(deleting.id), { method: 'DELETE' });
      if (epoch !== accountEpoch.current) return;
      setSaved((prev) => prev.filter((e) => e.id !== deleting.id));
      setDeleting(null);
      toast.success('시험지를 삭제했습니다.');
    } catch (e) {
      if (epoch === accountEpoch.current) toast.error((e as Error).message);
    }
  }
  async function download() {
    if (!exam) return;
    setDownloading(true);
    try {
      const { downloadPdf } = await import('@/lib/pdf');
      await downloadPdf(exam, answers);
      toast.success('PDF 파일을 다운로드했습니다.');
    } catch (e) {
      console.error('PDF export failed', e);
      toast.error('PDF를 만들지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.');
    } finally {
      setDownloading(false);
    }
  }
  return (
    <SidebarProvider style={{ '--sidebar-width': '236px' } as React.CSSProperties}>
      <Navigation
        view={view}
        count={saved.length}
        onNavigate={setView}
        onSettings={() => setSettings(true)}
      />
      <SidebarInset>
        <header className="topbar">
          <div>
            <SidebarTrigger className="mobile-menu" />
            <span>작업 공간</span>
            <span className="crumb">/</span>
            <strong>
              {view === 'saved'
                ? '내 시험지'
                : view === 'references'
                  ? '교사 자료함'
                  : view === 'guide'
                    ? '이용 안내'
                    : view === 'review'
                      ? '문항 검토'
                      : '문제 만들기'}
            </strong>
          </div>
          <div className="topbar-account">
            <button
              className={'connection ' + (ready ? 'on' : '')}
              onClick={() => setSettings(true)}
            >
              <span />
              {ready ? 'AI 사용 가능' : '예시 체험 모드'}
            </button>
            {signedIn ? (
              <button className="account-button" onClick={signOut} title={email}>
                로그아웃
              </button>
            ) : (
              <Link className="account-button" href="/login">
                로그인
              </Link>
            )}
          </div>
        </header>
        <main className="workspace">
          {view === 'create' && (
            <>
              <div className="page-heading">
                <p className="eyebrow">고2 영어 수업 준비</p>
                <h1>오늘은 어떤 문제를 만들까요?</h1>
                <p>
                  파일·사진·텍스트를 사용하거나, 기출을 조사해 새 지문을 만든 뒤 문제를 생성해요.
                </p>
              </div>
              <div className="steps">
                <span className="current">
                  <b>1</b> 지문과 유형 선택
                </span>
                <ArrowRight size={16} />
                <span>
                  <b>2</b> 문항 검토·수정
                </span>
                <ArrowRight size={16} />
                <span>
                  <b>3</b> 시험지 출력
                </span>
              </div>
              <div className="demo-start">
                {!ready && (
                  <>
                    <span>키 없이 편집과 출력을 먼저 체험해 보세요.</span>
                    <Button variant="outline" onClick={loadSample}>
                      예시 시험지 열기 <ArrowRight size={16} />
                    </Button>
                  </>
                )}
              </div>
              <div className="create-grid">
                <div className="form-stack">
                  <section className="panel">
                    <div className="section-title">
                      <span className="section-number">01</span>
                      <div>
                        <h2>지문을 준비해 주세요</h2>
                        <p>파일·사진·텍스트 또는 기출을 참고한 새 지문을 사용할 수 있어요.</p>
                      </div>
                    </div>
                    <label className="field-label" htmlFor="exam-title">
                      시험지 이름 <span>선택</span>
                    </label>
                    <Input
                      id="exam-title"
                      value={title}
                      maxLength={100}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="예: 2학년 3반 · 10월 독해 연습"
                    />
                    <PassageUpload
                      key={`${signedIn ? 'signed-in' : 'guest'}-upload-${passageSession}`}
                      signedIn={signedIn}
                      getAccountEpoch={() => accountEpoch.current}
                      onClear={() => {
                        setPassage('');
                        setPassageFile('');
                        setWebSources([]);
                      }}
                      onOpenLibrary={() => setView('references')}
                      onPassage={(text, filename, epoch) => {
                        if (epoch !== accountEpoch.current) return;
                        setPassage(text);
                        setPassageFile(filename);
                        setWebSources([]);
                        if (!title) setTitle(filename.replace(/\.[^.]+$/, ''));
                      }}
                    />
                    <div className="passage-label">
                      <label className="field-label" htmlFor="passage">
                        {passageFile
                          ? `${passageFile} · 지문 검토`
                          : '지문 텍스트 직접 입력·붙여넣기'}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setPassage(samplePassage);
                          setPassageFile('예시 지문');
                          setWebSources([]);
                          if (!title) setTitle('작은 행동이 만드는 변화');
                        }}
                      >
                        예시 지문으로 체험 <ArrowRight size={14} />
                      </button>
                    </div>
                    <>
                      <Textarea
                        id="passage"
                        className="passage-input"
                        value={passage}
                        maxLength={12000}
                        onChange={(e) => {
                          setPassage(e.target.value);
                          setWebSources([]);
                          if (!passageFile) setPassageFile('직접 입력한 지문');
                        }}
                        placeholder="영어 지문을 붙여넣거나 직접 입력하세요. 50단어 이상 필요합니다."
                        aria-label="지문 텍스트 직접 입력 또는 추출 결과 수정"
                      />
                      <div className="input-meta">
                        <span>원본을 사용했다면 대조하고 정답표·개인정보를 제거해 주세요.</span>
                        <span>
                          {words} 단어 · {passage.length.toLocaleString()} / 12,000자
                        </span>
                      </div>
                    </>
                    <PassageResearch
                      key={`${signedIn ? 'signed-in' : 'guest'}-research-${passageSession}`}
                      signedIn={signedIn}
                      getAccountEpoch={() => accountEpoch.current}
                      ready={ready}
                      seedText={passage}
                      difficulty={difficulty}
                      types={types}
                      onPassage={(result, epoch) => {
                        if (epoch !== accountEpoch.current) return;
                        setPassage(result.passage);
                        setPassageFile('웹 조사로 만든 새 지문');
                        setWebSources(result.sources);
                        setTitle(result.title);
                      }}
                    />
                  </section>
                  <section className="panel">
                    <div className="section-title">
                      <span className="section-number">02</span>
                      <div>
                        <h2>어떤 유형을 연습할까요?</h2>
                        <p>필요한 유형을 여러 개 선택할 수 있어요.</p>
                      </div>
                      <span className="selection-count">{types.length}개 선택</span>
                    </div>
                    <div className="type-grid">
                      {questionTypes.map((t) => (
                        <label
                          className={'type-card ' + (types.includes(t.id) ? 'selected' : '')}
                          key={t.id}
                        >
                          <div className="type-top">
                            <span className="type-symbol">{t.symbol}</span>
                            <Checkbox
                              checked={types.includes(t.id)}
                              onCheckedChange={(checked) =>
                                setTypes((prev) =>
                                  checked ? [...prev, t.id] : prev.filter((id) => id !== t.id),
                                )
                              }
                              aria-label={t.label}
                            />
                          </div>
                          <strong>{t.label}</strong>
                          <small>{t.description}</small>
                        </label>
                      ))}
                    </div>
                  </section>
                  <section className="panel">
                    <div className="section-title">
                      <span className="section-number">03</span>
                      <div>
                        <h2>마지막으로, 난이도와 문항 수</h2>
                        <p>우리 반에 맞게 조절해 주세요.</p>
                      </div>
                    </div>
                    <div className="options-row">
                      <div>
                        <label className="field-label">난이도</label>
                        <RadioGroup
                          className="difficulty"
                          value={difficulty}
                          onValueChange={setDifficulty}
                        >
                          {['기본', '보통', '심화'].map((d) => (
                            <label className={difficulty === d ? 'active' : ''} key={d}>
                              <RadioGroupItem value={d} aria-label={d} />
                              {d}
                            </label>
                          ))}
                        </RadioGroup>
                      </div>
                      <div>
                        <label className="field-label" id="count-label">
                          전체 문항 수
                        </label>
                        <Select value={count} onValueChange={setCount}>
                          <SelectTrigger aria-labelledby="count-label">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {[3, 5, 10].map((n) => (
                              <SelectItem value={String(n)} key={n}>
                                {n}문항
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {types.length > Number(count) && (
                      <p className="error-text">선택한 유형 수보다 문항 수가 적어요.</p>
                    )}
                  </section>
                </div>
                <aside className="summary-column">
                  <section className="summary-card">
                    <span className="summary-icon">
                      <FileText size={25} />
                    </span>
                    <h2>이번 시험지</h2>
                    <p>선생님의 선택을 모았어요.</p>
                    <dl>
                      <div>
                        <dt>대상</dt>
                        <dd>고등학교 2학년</dd>
                      </div>
                      <div>
                        <dt>난이도</dt>
                        <dd>{difficulty}</dd>
                      </div>
                      <div>
                        <dt>문항 수</dt>
                        <dd>{count}문항</dd>
                      </div>
                    </dl>
                    <div className="summary-types">
                      {types.map((t) => (
                        <span key={t}>{typeLabel(t)}</span>
                      ))}
                      {!types.length && <span>유형을 선택해 주세요</span>}
                    </div>
                    <div className="output-note">
                      <Check size={16} /> A4 시험지 PDF
                      <br />
                      <Check size={16} /> 정답·해설 별도 다운로드
                    </div>
                    <Button className="generate-button" onClick={generate} disabled={busy}>
                      {busy ? <LoaderCircle className="spin" size={19} /> : <Sparkles size={19} />}{' '}
                      {busy ? '문항을 만들고 있어요…' : 'AI 문제 만들기'}
                      {!busy && <ArrowRight size={18} />}
                    </Button>
                    <p className="summary-hint">
                      {ready
                        ? '생성 후 선생님의 검토가 필요해요.'
                        : 'AI 키 연결 전이에요. 아래 예시로 체험해 보세요.'}
                    </p>
                  </section>
                  <button className="sample-card" onClick={loadSample}>
                    <span className="sample-icon">
                      <BookOpen size={22} />
                    </span>
                    <strong>먼저 둘러볼까요?</strong>
                    <p>
                      준비된 6문항으로
                      <br />
                      편집부터 PDF까지 체험해요.
                    </p>
                    <span className="sample-link">
                      예시 시험지 둘러보기 <ArrowRight size={16} />
                    </span>
                  </button>
                  <div className="trust-note">
                    <ShieldCheck size={18} />
                    <p>
                      AI 초안을 선생님이 확인하고
                      <br />
                      완성하는 출제 도구입니다.
                    </p>
                  </div>
                </aside>
              </div>
            </>
          )}
          {view === 'review' && exam && (
            <>
              <button className="back-link" onClick={() => setView('create')}>
                <ArrowLeft size={17} /> 문제 만들기로
              </button>
              <div className="review-heading">
                <div>
                  <p className="eyebrow">문항 검토·수정</p>
                  <Input
                    className="title-input"
                    aria-label="시험지 제목"
                    value={exam.title}
                    maxLength={100}
                    onChange={(e) => setExam({ ...exam, title: e.target.value })}
                  />
                  <p>정답과 근거를 살펴보고, 우리 반에 맞게 다듬어 주세요.</p>
                </div>
                <Button variant="outline" onClick={save} disabled={saving}>
                  {saving ? <LoaderCircle className="spin" size={18} /> : <FolderOpen size={18} />}{' '}
                  내 시험지에 저장
                </Button>
              </div>
              {exam.sample && (
                <div className="info-banner">
                  <BookOpen size={21} />
                  <div>
                    <strong>미리 작성된 예시 시험지입니다.</strong>
                    <p>
                      입력한 지문으로 AI가 생성한 결과가 아닙니다. 수정·저장·PDF 기능을 체험할 수
                      있어요.
                    </p>
                  </div>
                </div>
              )}
              {exam.generation && (
                <div className="generation-meta">
                  <strong>AI 초안 · {exam.generation.model}</strong>
                  <span>
                    참고 자료:{' '}
                    {exam.generation.references.length
                      ? exam.generation.references.map((ref, index) => (
                          <span key={index}>
                            {referenceNames[ref.documentId] || '삭제된 자료'}
                            {ref.page ? ` · ${ref.page}쪽` : ''}
                            {index < exam.generation!.references.length - 1 ? ', ' : ''}
                          </span>
                        ))
                      : '없음'}
                  </span>
                  {!!exam.generation.webSources?.length && (
                    <span>
                      웹 조사 출처:{' '}
                      {exam.generation.webSources.map((source, index) => (
                        <span key={source.url}>
                          <a href={source.url} target="_blank" rel="noopener noreferrer">
                            {source.title}
                          </a>
                          {index < exam.generation!.webSources!.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              )}
              {!!exam.qualityWarnings?.length && (
                <section className="quality-panel">
                  <h2>
                    품질 검토 경고 {exam.qualityWarnings.filter((w) => !w.acknowledgedAt).length}건
                  </h2>
                  <p>
                    정답·보기·근거를 직접 확인하고 필요한 내용을 수정한 뒤 각 경고를 확인해 주세요.
                  </p>
                  {exam.qualityWarnings.map((w) => (
                    <article key={w.id}>
                      <strong>
                        {exam.questions.find((q) => q.id === w.questionId)?.number ??
                          exam.questions.findIndex((q) => q.id === w.questionId) + 1}
                        번 · {w.reason}
                      </strong>
                      <p>{w.evidence}</p>
                      <button
                        type="button"
                        disabled={
                          !!w.acknowledgedAt ||
                          !exam.questions.find((q) => q.id === w.questionId)?.reviewed
                        }
                        onClick={() =>
                          setExam((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  qualityWarnings: prev.qualityWarnings?.map((item) =>
                                    item.id === w.id
                                      ? { ...item, acknowledgedAt: new Date().toISOString() }
                                      : item,
                                  ),
                                }
                              : prev,
                          )
                        }
                      >
                        {w.acknowledgedAt ? '확인 완료' : '문항 검토 후 경고 확인'}
                      </button>
                    </article>
                  ))}
                </section>
              )}
              <div className="review-toolbar">
                <div>
                  <span className="review-count">
                    {reviewed} / {exam.questions.length}
                  </span>{' '}
                  문항 검토 완료
                </div>
                <div>
                  {exam.sample && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        if (!exam.questions.every(validQuestion)) {
                          toast.error('빈 항목이나 잘못된 정답을 먼저 수정해 주세요.');
                          return;
                        }
                        setExam({
                          ...exam,
                          questions: exam.questions.map((q) => ({ ...q, reviewed: true })),
                        });
                      }}
                    >
                      전체 검토 완료
                    </Button>
                  )}
                  <Button disabled={!canExport(exam)} onClick={() => setPreview(true)}>
                    <Eye size={18} /> PDF 미리보기
                  </Button>
                </div>
              </div>
              <div className="question-stack">
                {exam.questions.map((q, i) => (
                  <QuestionCard
                    key={q.id}
                    q={q}
                    index={i}
                    update={(patch) => updateQuestion(q.id, patch)}
                  />
                ))}
              </div>
              <div className="review-bottom">
                <p>모든 문항을 확인한 뒤 PDF를 다운로드할 수 있어요.</p>
                <Button disabled={!canExport(exam)} onClick={() => setPreview(true)}>
                  <Download size={18} /> 시험지 출력하기
                </Button>
              </div>
            </>
          )}
          {view === 'saved' && (
            <>
              <div className="page-heading saved-heading">
                <div>
                  <p className="eyebrow">수업 준비 기록</p>
                  <h1>
                    내 시험지 <span>{saved.length}</span>
                  </h1>
                  <p>저장한 시험지를 다시 열고, 다음 수업에 활용해 보세요.</p>
                </div>
                <Button onClick={() => setView('create')}>
                  <Plus size={18} /> 새 시험지
                </Button>
              </div>
              <div className="storage-note">
                시험지는 로그인한 선생님의 계정에 저장됩니다. 이전 체험판에서 만든 시험지는{' '}
                <a
                  href="https://mogomogo-english.kkm02113.chatgpt.site/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  기존 사이트
                </a>
                에서 PDF로 내려받아 보관해 주세요.
              </div>
              {!signedIn && (
                <div className="info-banner">
                  시험지를 저장하고 다른 기기에서 사용하려면 <Link href="/login">로그인</Link>해
                  주세요.
                </div>
              )}
              {!connected && (
                <div className="info-banner">
                  저장 서버 연결을 확인하지 못했습니다. 페이지를 새로고침해 주세요.
                </div>
              )}
              {saved.length ? (
                <div className="saved-grid">
                  {saved.map((e) => (
                    <article className="saved-card" key={e.id}>
                      <div className="saved-card-top">
                        <FileText size={26} />
                        <span>{e.sample ? '예시 편집본' : 'AI 초안'}</span>
                      </div>
                      <h2>{e.title}</h2>
                      <p>
                        고2 영어 · {e.difficulty} · {e.questions.length}문항
                      </p>
                      <small>{new Date(e.createdAt).toLocaleDateString('ko-KR')}</small>
                      <div className="saved-actions">
                        <Button
                          variant="outline"
                          onClick={() => {
                            setExam(e);
                            setView('review');
                          }}
                        >
                          열어보기 <ArrowRight size={17} />
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={e.title + ' 삭제'}
                          onClick={() => setDeleting(e)}
                        >
                          <Trash2 size={18} />
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <FolderOpen size={45} />
                  <h2>첫 시험지를 기다리고 있어요</h2>
                  <p>예시 시험지를 열어 수정하고 저장해 보세요.</p>
                  <Button onClick={loadSample}>
                    예시 시험지 열기 <ArrowRight size={17} />
                  </Button>
                </div>
              )}
            </>
          )}
          {view === 'references' && <ReferenceLibrary signedIn={signedIn} />}
          {view === 'guide' && (
            <>
              <div className="page-heading">
                <p className="eyebrow">처음 오셨나요?</p>
                <h1>지문 한 편에서, 시험지 한 장까지.</h1>
                <p>선생님의 판단을 중심에 둔 세 단계입니다.</p>
              </div>
              <div className="guide-grid">
                {[
                  [
                    '01',
                    '지문과 유형 선택',
                    '파일·사진·텍스트로 지문을 준비하거나, EBSi 고2 기출을 웹에서 조사해 새 지문을 만드세요. 지문과 유형을 확인한 뒤 문항을 생성할 수 있어요.',
                  ],
                  [
                    '02',
                    '문항 검토·수정',
                    '문제, 보기, 정답, 해설과 근거를 모두 확인하세요. 문항 수정을 누르면 직접 고칠 수 있어요. 수정한 문항은 다시 검토 표시해 주세요.',
                  ],
                  [
                    '03',
                    'A4 PDF 다운로드',
                    '검토를 마치면 학생용 시험지와 교사용 정답·해설을 각각 다운로드하세요. 내 시험지에 저장하면 다른 기기에서도 다시 편집할 수 있어요.',
                  ],
                ].map(([n, h, p]) => (
                  <section className="panel" key={n}>
                    <span className="guide-number">{n}</span>
                    <h2>{h}</h2>
                    <p>{p}</p>
                  </section>
                ))}
              </div>
              <section className="panel guide-details">
                <h2>이번 프로토타입에서 가능한 것</h2>
                <p>여섯 가지 유형 · 문항 직접 수정 · 시험지 저장 · 한글이 포함된 A4 PDF</p>
                <h2>사용 전에 알아두세요</h2>
                <p>
                  AI는 정답이 틀리거나 문항이 모호한 초안을 만들 수 있습니다. 실제 수업 전 선생님의
                  검토가 필요해요. 고2 수준으로 생성하도록 설정되어 있으며, 2022 개정 교육과정
                  성취기준 자동 검증과 교재 검색은 아직 제공하지 않습니다.
                </p>
                <p>
                  사진 OCR과 AI 문항 생성 시 해당 자료·지문은 OpenRouter와 선택된 AI 제공자에게
                  전달됩니다. 학생 개인정보를 제거하고 사용 권한이 있는 자료만 올려 주세요.
                </p>
                <p>
                  예시 시험지는 로그인 없이 편집·출력할 수 있습니다. 시험지 저장과 자료 업로드에는
                  로그인이 필요합니다. AI 사용량은 운영자가 설정한 전체 일일 한도 내에서 공유됩니다.
                </p>
                <Button variant="outline" onClick={loadSample}>
                  예시로 시작하기 <ArrowRight size={17} />
                </Button>
              </section>
            </>
          )}
        </main>
        <footer className="main-footer">
          모고모고 <span>선생님과 함께 다듬어 가는 영어 출제 도구</span>
        </footer>
      </SidebarInset>
      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>사용 설정</DialogTitle>
            <DialogDescription>AI 문제 생성은 운영자가 연결한 키로 제공됩니다.</DialogDescription>
          </DialogHeader>
          <div className="settings-status">
            <span className={'status-dot ' + (ready ? 'on' : '')} />
            {ready ? 'AI가 연결되어 있습니다.' : 'AI 연결을 준비하고 있습니다.'}
          </div>
          <p className="muted-copy">
            AI 키는 운영자가 서버에 연결합니다. 예시 편집과 PDF는 로그인 없이 사용할 수 있습니다.
          </p>
          <Button
            onClick={() => {
              setSettings(false);
              toast.success('설정을 적용했습니다.');
            }}
          >
            확인
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent className="preview-dialog">
          <DialogHeader>
            <DialogTitle>출력 미리보기</DialogTitle>
            <DialogDescription>
              A4 PDF로 저장합니다. 실제 PDF에서는 분량에 따라 페이지가 나뉩니다.
            </DialogDescription>
          </DialogHeader>
          <div className="preview-controls">
            <Tabs
              value={answers ? 'answers' : 'paper'}
              onValueChange={(v) => setAnswers(v === 'answers')}
            >
              <TabsList>
                <TabsTrigger value="paper">학생용 시험지</TabsTrigger>
                <TabsTrigger value="answers">정답·해설</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button onClick={download} disabled={downloading}>
              {downloading ? <LoaderCircle className="spin" size={18} /> : <Download size={18} />}{' '}
              {downloading ? 'PDF 준비 중' : 'PDF 다운로드'}
            </Button>
          </div>
          <div className="paper-scroll">
            {exam && (
              <article className="paper">
                <div className="paper-kicker">
                  고2 영어 · 모고모고 {exam.sample && '· 예시 시험지'}
                </div>
                <h2>
                  {exam.title}
                  {answers && ' — 정답 및 해설'}
                </h2>
                {!answers && (
                  <div className="student-line">2학년 ____반 ____번 이름 ____________</div>
                )}
                {exam.questions.map((q, i) => (
                  <section className="paper-question" key={q.id}>
                    <h3>
                      {q.number ?? i + 1}. {q.prompt}
                    </h3>
                    {answers ? (
                      <>
                        <p>
                          <strong>정답</strong> {q.answer}
                        </p>
                        <p>
                          <strong>해설</strong> {q.explanation}
                        </p>
                        <p>
                          <strong>근거</strong> {q.evidence}
                        </p>
                      </>
                    ) : (
                      <>
                        <p>{q.passage}</p>
                        {q.choices.map((c, j) => (
                          <p key={j}>
                            {['①', '②', '③', '④', '⑤'][j]} {c}
                          </p>
                        ))}
                        {!q.choices.length && (
                          <p className="answer-line">
                            답: __________________________________________________
                          </p>
                        )}
                      </>
                    )}
                  </section>
                ))}
              </article>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>시험지를 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              ‘{deleting?.title}’을 내 시험지에서 삭제합니다. 다운로드한 PDF는 유지됩니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Toaster richColors position="top-center" />
    </SidebarProvider>
  );
}
function QuestionCard({
  q,
  index,
  update,
}: {
  q: Question;
  index: number;
  update: (patch: Partial<Question>) => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <section className={'question-card ' + (q.reviewed ? 'is-reviewed' : '')}>
      <header>
        <div>
          <span className="question-number">{String(q.number ?? index + 1).padStart(2, '0')}</span>
          <span className="type-tag">{typeLabel(q.type)}</span>
        </div>
        <Button variant="ghost" onClick={() => setEditing(!editing)}>
          {editing ? <Check size={17} /> : <Pencil size={17} />}{' '}
          {editing ? '수정 닫기' : '문항 수정'}
        </Button>
      </header>
      {editing ? (
        <div className="question-editor">
          <label>
            문제
            <Textarea value={q.prompt} onChange={(e) => update({ prompt: e.target.value })} />
          </label>
          <label>
            지문
            <Textarea
              className="edit-passage"
              value={q.passage}
              onChange={(e) => update({ passage: e.target.value })}
            />
          </label>
          {q.choices.map((c, j) => (
            <label key={j}>
              보기 {j + 1}
              <Input
                value={c}
                onChange={(e) =>
                  update({ choices: q.choices.map((v, k) => (j === k ? e.target.value : v)) })
                }
              />
            </label>
          ))}
          <label>
            {q.choices.length ? '정답 번호 (1~5)' : '예시 답안'}
            <Input value={q.answer} onChange={(e) => update({ answer: e.target.value })} />
          </label>
          <label>
            해설
            <Textarea
              value={q.explanation}
              onChange={(e) => update({ explanation: e.target.value })}
            />
          </label>
          <label>
            지문 근거
            <Textarea value={q.evidence} onChange={(e) => update({ evidence: e.target.value })} />
          </label>
        </div>
      ) : (
        <>
          <h3>{q.prompt}</h3>
          <div className="question-passage">{q.passage}</div>
          {q.choices.length > 0 && (
            <ol className="choices">
              {q.choices.map((c, j) => (
                <li key={j}>
                  <span>{['①', '②', '③', '④', '⑤'][j]}</span>
                  {c}
                </li>
              ))}
            </ol>
          )}
          <div className="answer-panel">
            <p>
              <strong>정답</strong>
              <span>{q.answer}</span>
            </p>
            <p>
              <strong>해설</strong>
              <span>{q.explanation}</span>
            </p>
            <p>
              <strong>근거</strong>
              <span className="evidence">{q.evidence}</span>
            </p>
          </div>
        </>
      )}
      <label className="review-check">
        <Checkbox
          checked={q.reviewed}
          onCheckedChange={(checked) => {
            if (checked && !validQuestion(q)) {
              toast.error('빈 항목, 중복 보기 또는 정답 번호를 확인해 주세요.');
              return;
            }
            update({ reviewed: !!checked });
          }}
        />{' '}
        문제·정답·해설을 확인했어요
      </label>
      {!validQuestion(q) && (
        <p className="error-text">입력이 비어 있거나 문항 형식이 올바르지 않습니다.</p>
      )}
    </section>
  );
}
