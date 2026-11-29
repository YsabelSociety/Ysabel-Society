'use client';
import { BrandLogo } from './brand-logo';
import { useSessionRetention } from './use-session-retention';
import { ChartBoundary } from './social-performance';
import { lazy, Suspense, memo, useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { VisitedPanel } from './visited-panel';
import { dashboardDestination, type DashboardJump } from '@/lib/dashboard-navigation';
import { useDashboardNavigation } from './use-dashboard-navigation';
import { legacySevenRoomsReviews, reviewLocation, reviewsHref } from '@/lib/reviews-navigation';
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  ScanEye,
  Users,
  Globe,
  Mail,
  MapPin,
  Grid2X2,
  Smartphone,
  Images,
  CalendarDays,
  Sparkles,
  GitCompareArrows,
  FileText,
  Plug,
  Database,
  Settings,
  Search,
  ArrowUpRight,
  ArrowDownToLine,
  ChevronRight,
  ChevronDown,
  Menu,
  LogOut,
  Sun,
  Check,
  X,
  RefreshCw,
  ShieldCheck,
  MessageCircle,
  MessageSquareText,
  AtSign,
} from 'lucide-react';
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WorkspaceIntro, useWorkspaceIntro } from './workspace-intro';
import { type DataCenterSection } from './data-center-navigation';
const DataCenter = lazy(() => import('./data-center'));
import { AdminGate } from './admin-gate';
import {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  METRICS,
  ANCHOR,
  iso,
  metricAvailable,
  CHANNELS,
  compact,
  total,
  filterDaily,
  dateRange,
  previousRange,
  type Post,
  type Range,
} from '@/lib/analytics';
import { Picker } from './controls';
import Overview from './overview';
import { SourceStatusContext } from './source-badge';
import { sourceFeedLabel } from '@/lib/source-status';
import { useWorkspace } from './use-workspace';
import { useSourceAnalytics } from './use-analytics';
import { deferredSection } from './deferred-section';
const loadAnalytics = () => import('./analytics-pages');
const loadCommunity = () => import('./community');
const loadReports = () => import('./reports');
const loadContent = () => import('./content');
const PerformancePage = deferredSection('performance', () => loadAnalytics().then(m=>({default:m.PerformancePage})));
const AudiencePage = deferredSection('audience', () => loadAnalytics().then(m=>({default:m.AudiencePage})));
const WebsitePage = deferredSection('website', () => loadAnalytics().then(m=>({default:m.WebsitePage})));
const EmailMarketing = deferredSection('Email Marketing', () => import('./email-marketing'));
const ComparisonsPage = deferredSection('comparisons', () => loadAnalytics().then(m=>({default:m.ComparisonsPage})));
const InsightsPage = deferredSection('insights', () => loadAnalytics().then(m=>({default:m.InsightsPage})));
const ReportsPage = deferredSection('reports', () => loadReports().then(m=>({default:m.ReportsPage})));
const ExportDialog = deferredSection('export', () => loadReports().then(m=>({default:m.ExportDialog})));
const PostDetail = deferredSection('post details', () => loadContent().then(m=>({default:m.PostDetail})));
const ContentIntelligence = deferredSection('content', () => loadContent().then(m=>({default:m.ContentIntelligence})));
const SettingsPage = deferredSection('settings', () => import('./system-pages').then(m=>({default:m.SettingsPage})));
const AdminPanel = deferredSection('administration', () => import('./admin-panel').then(m=>({default:m.AdminPanel})));
const SourceReports = deferredSection('source reports', () => import('./source-reports').then(m=>({default:m.SourceReports})));
const CommunityPage = deferredSection('inbox', () => loadCommunity().then(m=>({default:m.CommunityPage})));
const Reviews = deferredSection('reviews', () => import('./reviews'));
const sectionLoads: Record<string, () => Promise<unknown>> = {Performance:loadAnalytics,Audience:loadAnalytics,Website:loadAnalytics,'Email Marketing':()=>import('./email-marketing'),Insights:loadAnalytics,Comparisons:loadAnalytics,'Google Business':()=>import('./source-reports'),Reviews:()=>import('./reviews'),Inbox:loadCommunity,Reports:loadReports,'Content Intelligence':loadContent,'Seven Rooms':()=>import('./sevenrooms'),'Data Center':()=>import('./data-center'),'Admin Panel':()=>import('./admin-panel'),Settings:()=>import('./system-pages')};
function preloadSection(name:string) { void sectionLoads[name]?.().catch(()=>{}); }
import { useInboxSync } from './use-inbox-sync';
import { useAutoRefresh } from './use-auto-refresh';
import { calendarDate } from '@/lib/sync-window';
const SevenRooms = lazy(() => import('./sevenrooms'));
const groups = [
  {
    label: 'WORKSPACE',
    items: [
      ['Overview', LayoutDashboard],
      ['Performance', ChartNoAxesCombined],
      ['Content Intelligence', ScanEye],
      ['Audience', Users],
      ['Website', Globe],
      ['Email Marketing', Mail],
      ['Google Business', MapPin],
    ],
  },
  {
    label: 'COMMUNITY',
    items: [
      ['Inbox', MessageCircle],
      ['Reviews', MessageSquareText],
      ['Seven Rooms', Users],
    ],
  },
  {
    label: 'INTELLIGENCE',
    items: [
      ['Insights', Sparkles],
      ['Comparisons', GitCompareArrows],
      ['Reports', FileText],
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      ['Admin Panel', ShieldCheck],
      ['Data Center', Database],
      ['Settings', Settings],
    ],
  },
];
const StableOverview = memo(Overview);
const StablePerformance = memo(PerformancePage);
const names = [...groups.flatMap((g) => g.items.map((i) => String(i[0]))), 'Connections', 'Data Sources'];
const dateOptions = [
  'Today',
  'Yesterday',
  'Last 3 Days',
  'Last 7 Days',
  'Previous 7 Days',
  'This Week',
  'Previous Week',
  'Last 30 Days',
  'This Month',
  'Previous Month',
  'Quarter',
  'Year to Date',
  'Last Year',
  'Custom Range',
];
const headings: Record<string, [string, string]> = {
  'Data Center': ['A quiet place for daily updates.', 'Refresh sources, manage imports, and explore the report archive.'],
  'Seven Rooms': ['Guest Intelligence', 'Understand who visits, how they return, and who to speak to next.'],
  Reviews: ['Reviews', 'Google Business, SevenRooms and social media feedback, guest details and reports.'],
  'Admin Panel': [
    'Admin panel',
    'Manage conversations, connections and preferences for Ysabel Society.',
  ],
  Overview: [
    'Ysabel Society · Digital Overview',
    'All your digital activity, in one connected view.',
  ],
  Performance: [
    'Every channel. One perspective.',
    'Follow the movement, understand the momentum.',
  ],
  'Content Intelligence': [
    'The stories that resonate.',
    'Look closer at what your audience remembers.',
  ],
  Audience: [
    'Meet your community.',
    'How your audience grows, and where it gathers.',
  ],
  Website: [
    'From attention to intention.',
    'Understand the paths people take through Ysabel Society online.',
  ],
  'Email Marketing': [
    'Email Marketing',
    'Newsletters, audience activity and the conversations that follow.',
  ],
  'Google Business': [
    'Discovery starts here.',
    'A view of Search, Maps and customer actions.',
  ],
  Inbox: [
    'Every conversation matters.',
    'Track enquiries, outstanding replies and the people waiting to hear from you.',
  ],
  Mentions: [
    'The stories around Ysabel Society.',
    'Follow captured mentions and story reposts across your community.',
  ],
  Insights: [
    'The story behind the numbers.',
    'Signals, context and the next questions worth asking.',
  ],
  Comparisons: [
    'A different point of view.',
    'Compare periods and channels with context.',
  ],
  Reports: [
    'Perspective, beautifully presented.',
    'A clear account of performance for Ysabel Society ownership.',
  ],
  Connections: [
    'One connected ecosystem.',
    'Bring the sources behind your business into view.',
  ],
  'Data Sources': [
    'Confidence in every number.',
    'Definitions, availability and where each observation comes from.',
  ],
  Settings: [
    'Your workspace, considered.',
    'A single workspace for Ysabel Society.',
  ],
};
function MobileCategoryMenu({ page }: { page: string }) {
  const { openMobile, toggleSidebar } = useSidebar();
  const label = page === 'Overview' ? 'Marketing Data' : page;
  return (
    <button
      type="button"
      className="mobile-category-menu"
      onClick={toggleSidebar}
      aria-label={`Categories: ${label}`}
      aria-expanded={openMobile}
      aria-haspopup="dialog"
      title={`Browse categories · ${label}`}
    >
      <Menu size={16} aria-hidden="true" />
      <span>{label}</span>
      <ChevronDown size={12} aria-hidden="true" />
    </button>
  );
}

export default function Workspace({
  initialPage = 'Overview',
}: {
  initialPage?: string;
}) {
  useSessionRetention();
  const data = useWorkspace();
  const unit = 'Ysabel Society';
  const [liveClock, setLiveClock] = useState(false);
  const [dashboardJump, setDashboardJump] = useState<DashboardJump | null>(null);
  const dashboardJumpId = useRef(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dataCenterSection, setDataCenterSection] = useState<DataCenterSection>('refresh');
  const [today, setToday] = useState(() => calendarDate('Europe/Tirane'));
  const liveInitialized = useRef(false);
  const [page, setPage] = useState(
      names.includes(initialPage) ? initialPage : 'Overview',
    ),
    [date, setDate] = useState('This Month'),
    [comparison, setComparison] = useState('Previous Period'),
    [custom, setCustom] = useState<Range>({
      start: '2026-08-01',
      end: '2026-08-31',
    }),
    [command, setCommand] = useState(false),
    [exportOpen, setExportOpen] = useState(false),
    [post, setPost] = useState<Post | null>(null),
    [metric, setMetric] = useState<string | null>(null);
  const range = useMemo(
    () => dateRange(date, custom, today),
    [date, custom, today],
  );
  useEffect(() => {
    const update = () => setToday(calendarDate(data.settings.timezone));
    update();
    const timer = setInterval(update, 60000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [data.settings.timezone]);
  const onLive = useCallback(() => {
    setLiveClock(true);
    if (!liveInitialized.current) {
      liveInitialized.current = true;
      setDate('This Month');
    }
  }, []);
  const source = useSourceAnalytics(unit, range, comparison, onLive),
    rows = source.rows,
    previous = source.previous;
  // Display the saved reports before background provider calls compete for IO.
  // Keep this ready once loaded so changing the date does not restart a sync.
  const reportsLoaded = useRef(false);
  if (source.ready) reportsLoaded.current = true;
  const syncState = useAutoRefresh(data.ready, data.settings.timezone);
  useInboxSync(data.ready && reportsLoaded.current);
  const analyticsData = useMemo(() =>
    source.mode === 'live' ? { ...data, posts: source.posts } : data,
    [source.mode, source.posts, data.posts, data.settings, data.annotations, data.reports, data.user, data.ready, data.error, data.busy, data.notice]);
  useEffect(() => {
    const showHistory = (event: Event) => {
      const value = (event as CustomEvent<Range>).detail;
      if (
        !value ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value.start) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value.end) ||
        value.start > value.end
      )
        return;
      setCustom(value);
      setDate('Custom Range');
      setComparison('No Comparison');
    };
    window.addEventListener('ysabel:history-range', showHistory);
    return () =>
      window.removeEventListener('ysabel:history-range', showHistory);
  }, []);
  const visiblePosts = useMemo(() => analyticsData.posts.filter(
    (p) => p.date >= range.start && p.date <= range.end,
  ), [analyticsData.posts, range]);
  const navigate = useCallback((name: string) => {
    if (!names.includes(name)) return;
    setDashboardJump(null);
    if (name === 'Reviews' || location.hash === '#Reviews') {
      const url = new URL(location.href);
      url.hash = name;
      history.replaceState(history.state, '', url);
    }
    if (name === 'Overview') setDate('This Month');
    setMobileMenuOpen(false);
    if (name === 'Connections' || name === 'Data Sources') { setDataCenterSection('access'); setPage('Data Center'); }
    else setPage(name);
    setCommand(false);
  }, []);
  const openDashboardData = useCallback((channel: string, metric: string) => {
    const target = dashboardDestination(channel, metric);
    navigate(target.page);
    setDashboardJump({ ...target, id: ++dashboardJumpId.current });
  }, [navigate]);
  useDashboardNavigation(dashboardJump, page);
  useEffect(() => {
    const open = (event: Event) => {
      const section = (event as CustomEvent).detail;
      setDataCenterSection(['refresh','reports','access'].includes(section) ? section : 'refresh');
      setMobileMenuOpen(false); setPage('Data Center'); setCommand(false);
    };
    window.addEventListener('ysabel:open-data-center', open);
    return () => window.removeEventListener('ysabel:open-data-center', open);
  }, []);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [page]);
  useEffect(() => {
    const read = () => {
      if (legacySevenRoomsReviews(location.search, location.hash)) {
        const selected = reviewLocation(location.search);
        history.replaceState(history.state, '', reviewsHref('sevenrooms', selected));
        setPage('Reviews');
        return;
      }
      let name =
        location.pathname.replace(/\/$/, '') === '/marketingdata/admin'
          ? 'Admin Panel'
          : location.pathname.replace(/\/$/, '') ===
              '/marketingdata/connections'
            ? 'Connections'
            : 'Overview';
      try {
        const section = decodeURIComponent(location.hash.slice(1));
        if (names.includes(section)) name = section;
      } catch {}
      if (name === 'Connections' || name === 'Data Sources') { setDataCenterSection('access'); setPage('Data Center'); }
      else setPage(names.includes(name) ? name : 'Overview');
    };
    read();
    window.addEventListener('popstate', read);
    window.addEventListener('hashchange', read);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommand((v) => !v);
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('popstate', read);
      window.removeEventListener('hashchange', read);
    };
  }, []);
  const currentMetricsRef = useRef({ mode: source.mode, unit, range, rows });
  currentMetricsRef.current = { mode: source.mode, unit, range, rows };
  useEffect(() => {
    const context = (document as any).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    const register = (tool: any) => {
      try {
        void Promise.resolve(
          context.registerTool(tool, { signal: lifecycle.signal }),
        ).catch(() => {});
      } catch {}
    };
    register({
      name: 'navigate_ysabel_workspace',
      title: 'Open a Ysabel Society section',
      description:
        'Navigate to an existing section of the Ysabel Society workspace.',
      inputSchema: {
        type: 'object',
        properties: { section: { type: 'string', enum: names } },
        required: ['section'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
      execute: async (input: any) => {
        if (!input || !names.includes(input.section))
          throw new Error('Unknown section');
        navigate(input.section);
        return { section: input.section };
      },
    });
    register({
      name: 'read_ysabel_metrics',
      title: 'Read visible metrics',
      description:
        'Read the current date-filtered metrics, data mode and definitions.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async () => ({
        mode: currentMetricsRef.current.mode,
        unit: currentMetricsRef.current.unit,
        range: currentMetricsRef.current.range,
        metrics: METRICS.map((m) => ({
          name: m.label,
          value: metricAvailable(currentMetricsRef.current.rows, m.key)
            ? total(currentMetricsRef.current.rows, m.key)
            : null,
          definition: m.definition,
        })),
      }),
    });
    register({
      name: 'read_ysabel_history',
      title: 'Read imported history coverage',
      description:
        'Read saved history-import progress and earliest and latest available records for the connected accounts.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async () => {
        const r = await fetch('/marketingdata/api/history', {
          cache: 'no-store',
        });
        if (!r.ok) throw new Error('History status unavailable.');
        return r.json();
      },
    });
    register({
      name: 'read_ysabel_connections',
      title: 'Read connection and refresh status',
      description:
        'Read connected account labels, granted permission names, latest import times and report coverage. Does not return credentials or tokens.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async () => {
        const response = await fetch('/marketingdata/api/connectors', {
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Connection status unavailable.');
        const result: any = await response.json();
        return {
          groups: result.groups.map((g: any) => ({
            id: g.id,
            configured: g.configured,
            authorized: g.authorized,
            grantedScopes: g.grantedScopes,
          })),
          links: result.links.map((l: any) => ({
            source: l.source,
            label: l.label,
            autoSync: l.autoSync,
            snapshot: l.snapshot,
          })),
        };
      },
    });
    register({
      name: 'import_ysabel_history_batch',
      title: 'Import an available-history batch',
      description:
        'Start or continue a saved history import for an already connected account. Imports one bounded batch and saves progress; call again until done. Does not change permissions or connect new accounts.',
      inputSchema: {
        type: 'object',
        properties: {
          source: {
            type: 'string',
            enum: ['instagram', 'facebook', 'tiktok', 'ga4', 'gbp'],
          },
        },
        required: ['source'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
      execute: async (input: any) => {
        if (
          !['instagram', 'facebook', 'tiktok', 'ga4', 'gbp'].includes(
            input?.source,
          )
        )
          throw new Error('Choose a connected reporting source.');
        const call = async (op: string) => {
          const r = await fetch('/marketingdata/api/history', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ source: input.source, op }),
            }),
            body: any = await r.json();
          if (!r.ok) throw new Error(body.error || 'Import unavailable.');
          return body;
        };
        const job = await call('start');
        const result = job.phase === 'done' ? job : await call('step');
        window.dispatchEvent(new Event('ysabel:sources-updated'));
        return result;
      },
    });
    return () => lifecycle.abort();
  }, []);
  const heading = headings[page];
  const [greeting, setGreeting] = useState('Good afternoon.');
  useEffect(() => {
    const h = Number(
      new Intl.DateTimeFormat('en', {
        hour: 'numeric',
        hourCycle: 'h23',
        timeZone: data.settings.timezone,
      }).format(new Date()),
    );
    setGreeting(
      h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.',
    );
  }, [data.settings.timezone]);
  const [communityLoad, setCommunityLoad] = useState({
    kind: '',
    ready: false,
    error: '',
  });
  const communityKind = page === 'Inbox' ? 'message' : '';
  const independentSourcePage = page === 'Email Marketing' || page === 'Reviews';
  const communityReady =
    !communityKind ||
    (communityLoad.kind === communityKind && communityLoad.ready);
  const initialError =
    (!data.ready ? data.error : '') ||
    (!independentSourcePage && !source.ready ? source.error : '') ||
    (communityKind === communityLoad.kind ? communityLoad.error : '');
  const initialReady =
    data.ready && (independentSourcePage || source.ready) && communityReady && !initialError;
  const initialStages = [
    data.ready,
    ...(independentSourcePage ? [] : [source.ready]),
    ...(communityKind ? [communityReady] : []),
  ];
  const initialProgress =
    initialStages.filter(Boolean).length / initialStages.length;
  const syncBusy = syncState.running || source.refreshing;
  const intro = useWorkspaceIntro(!!initialReady);
  const showLoadingScene = intro.visible;
  const retryInitialLoad = () => {
    void data.load();
    window.dispatchEvent(new Event('ysabel:sources-updated'));
    window.dispatchEvent(new Event('ysabel:community-updated'));
  };
  return (
    <>
      {showLoadingScene && (
        <WorkspaceIntro
          leaving={
            intro.leaving
          }
          progress={initialProgress}
          complete={!!initialReady}
          refreshing={false}
          error={initialError}
          onRetry={retryInitialLoad}
        />
      )}
      <div
        inert={showLoadingScene}
        aria-hidden={showLoadingScene || undefined}
      >
        <SourceStatusContext.Provider value={source.sourceStatus}><TooltipProvider>
          <SidebarProvider
            className="workspace-shell"
            data-section={page}
            mobileBreakpoint={640}
            open={true}
            openMobile={mobileMenuOpen}
            onOpenMobileChange={setMobileMenuOpen}
          >
            <Sidebar
              className="ys-sidebar"
              side="left"
              aria-label="Workspace navigation"
            >
              <SidebarHeader>
                <button
                  onClick={() => navigate('Overview')}
                  className="workspace-brand-button"
                  type="button"
                  aria-label="Ysabel Society overview"
                >
                  <BrandLogo />
                </button>
                <div className="brand-caption">DIGITAL INTELLIGENCE</div>
              </SidebarHeader>
              <SidebarContent>
                {groups.map((group) => (
                  <SidebarGroup key={group.label}>
                    <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                    <SidebarMenu>
                      {group.items.map(([name, Icon]: any) => (
                        <SidebarMenuItem key={name}>
                          <SidebarMenuButton
                            type="button"
                            data-nav={name}
                            isActive={page === name}
                            onPointerEnter={() => preloadSection(name)}
                            onFocus={() => preloadSection(name)}
                            onClick={() => navigate(name)}
                          >
                            <Icon size={17} />
                            <span>{name}</span>
                            {page === name && <span className="nav-dot" />}
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      ))}
                    </SidebarMenu>
                  </SidebarGroup>
                ))}
              </SidebarContent>
              <SidebarFooter>
                <button
                  className="sync-status"
                  onClick={() => navigate('Data Center')}
                >
                  <i />
                  {!source.ready ? (source.error ? 'Data temporarily unavailable' : 'Loading data…') : source.mode === 'live'
                    ? source.sourceStatus.some(
                        (s) => s.status === 'Needs Attention',
                      )
                      ? 'Connections need attention'
                      : 'Data Center'
                    : 'Demo workspace'}
                  <span>
                    {!source.ready ? 'Reconnects automatically' : source.mode === 'live'
                      ? 'Check imports and access'
                      : 'Sample data · 5 Sep 2026'}
                  </span>
                </button>
                <button
                  className="profile"
                  onClick={() => navigate('Admin Panel')}
                >
                  <span className="avatar">YS</span>
                  <span>
                    Ysabel Society<small>Open admin panel</small>
                  </span>
                  <ChevronRight size={14} />
                </button>
              </SidebarFooter>
            </Sidebar>
            <main className="workspace">
              <header className="topbar">
                <div className="workspace-picker">
                  <MobileCategoryMenu page={page} />
                  <span className="workspace-location">{page}</span>
                </div>
                <div className="top-actions">
                  <button className="secondary" onClick={() => navigate('Data Center')} aria-label="Open Data Center"><Database size={16}/><span className="header-desktop-label">Data Center</span></button>
                  <button
                    className="admin-launch header-sign-out"
                    onClick={async () => {
                      const response = await fetch(
                        '/marketingdata/api/session',
                        {
                          method: 'DELETE',
                        },
                      );
                      if (response.ok) location.assign('/marketingdata/login');
                    }}
                    aria-label="Sign out"
                    title="Sign out"
                  >
                    <LogOut
                      className="header-mobile-label"
                      size={18}
                      aria-hidden="true"
                    />
                    <span className="header-desktop-label">Sign out</span>
                  </button>
                  <button
                    className="admin-launch header-admin"
                    onClick={() => navigate('Admin Panel')}
                    aria-label="Open admin panel"
                    aria-current={page === 'Admin Panel' ? 'page' : undefined}
                  >
                    <ShieldCheck size={16} />
                    <span>Admin panel</span>
                  </button>
                  {page !== 'Email Marketing' && <button
                    className="demo-badge"
                    onClick={() => navigate('Data Center')}
                  >
                    <i />
                    {!source.ready ? (source.error ? 'Reconnecting' : 'Loading data') : source.mode === 'live' ? 'Live sources' : 'Demo Data'}
                  </button>}
                  <button
                    className="search-button"
                    aria-label="Search workspace"
                    onClick={() => setCommand(true)}
                  >
                    <Search size={17} />
                    <span>Search anything</span>
                    <kbd>⌘ K</kbd>
                  </button>
                  <button
                    className="avatar small header-admin"
                    aria-label="Open admin panel"
                    onClick={() => navigate('Admin Panel')}
                  >
                    YS
                  </button>
                </div>
              </header>
              <div className="page-body" data-dashboard-page={page}>
                <div className="breadcrumb">
                  Workspace <ChevronRight size={12} />
                  <span>{page}</span>
                </div>
                <div className="page-heading">
                  <div>
                    <div className="eyebrow">
                      <Sun size={13} />{' '}
                      {page === 'Overview'
                        ? 'YOUR DAILY PERSPECTIVE'
                        : 'YSABEL SOCIETY / ' + page.toUpperCase()}
                    </div>
                    <h1>{heading[0]}</h1>
                    <p>
                      {page === 'Overview' ? greeting + ' ' : ''}
                      {heading[1]}
                    </p>
                  </div>
                  {page !== 'Admin Panel' && page !== 'Seven Rooms' && page !== 'Reviews' && page !== 'Data Center' && page !== 'Email Marketing' && (
                    <button
                      className="secondary"
                      onClick={() => setExportOpen(true)}
                    >
                      <ArrowDownToLine size={15} /> Export report
                    </button>
                  )}
                </div>
                {page !== 'Admin Panel' && page !== 'Seven Rooms' && page !== 'Reviews' && page !== 'Data Center' && page !== 'Email Marketing' && (
                  <div className="filter-row">
                    <div className="inline-controls">
                      <CalendarDays size={15} />
                      <Picker
                        value={date}
                        onChange={setDate}
                        options={dateOptions}
                        label="Date range"
                      />
                      <span className="date-caption">
                        {new Date(
                          range.start + 'T12:00:00Z',
                        ).toLocaleDateString('en', {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        –{' '}
                        {new Date(range.end + 'T12:00:00Z').toLocaleDateString(
                          'en',
                          {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          },
                        )}
                      </span>
                      <span className="divider" />
                      <GitCompareArrows size={15} />
                      <Picker
                        value={comparison}
                        onChange={setComparison}
                        options={[
                          'Previous Period',
                          'Previous Month',
                          'Previous Year',
                          'No Comparison',
                        ]}
                        label="Comparison"
                      />
                      {date !== 'This Month' && (
                        <button
                          className="clear-filters"
                          onClick={() => {
                            setDate('This Month');
                            setComparison('Previous Period');
                          }}
                        >
                          Clear filters <X size={11} />
                        </button>
                      )}
                    </div>
                    <span className="freshness"><span className="small-dot" />{!source.ready ? (source.error ? 'Data unavailable · reconnecting' : 'Loading data…') : source.detailsPending ? 'Loading source details…' : source.mode === 'live' ? sourceFeedLabel(source.sourceStatus, ['Google Business', 'Website'].includes(page) ? page : undefined) : 'Preview data'}</span>
                  </div>
                )}
                {page !== 'Admin Panel' && page !== 'Seven Rooms' && page !== 'Reviews' && page !== 'Data Center' && page !== 'Email Marketing' && date === 'Custom Range' && (
                  <div className="custom-dates">
                    <label>
                      From
                      <input
                        type="date"
                        value={custom.start}
                        max={custom.end}
                        onChange={(e) =>
                          e.target.value &&
                          e.target.value <= custom.end &&
                          setCustom({ ...custom, start: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      To
                      <input
                        type="date"
                        value={custom.end}
                        min={custom.start}
                        onChange={(e) =>
                          e.target.value &&
                          e.target.value >= custom.start &&
                          setCustom({ ...custom, end: e.target.value })
                        }
                      />
                    </label>
                  </div>
                )}
                {data.error && (
                  <div className="save-error" role="alert">
                    <InfoSymbol />
                    {data.error}
                    <button onClick={() => void data.load()}>Retry</button>
                  </div>
                )}
                {page !== 'Reviews' && source.error && (
                  <div className="save-error" role="alert">
                    {source.error}
                  </div>
                )}
                <div className="view-content">
                  <VisitedPanel active={page === 'Seven Rooms'}><Suspense fallback={<p role="status">Opening guest intelligence…</p>}><SevenRooms /></Suspense></VisitedPanel>
                  {page === 'Admin Panel' && (
                    <AdminGate title="Admin panel">
                      <AdminPanel
                        data={data}
                        onSelect={setPost}
                        onNavigate={navigate}
                      />
                    </AdminGate>
                  )}
                  <VisitedPanel active={page === 'Overview'}><StableOverview
                      sceneEnabled={!intro.visible}
                      dailyPending={!source.ready}
                      contentLoading={source.detailsPending}
                      live={source.mode === 'live'}
                      range={range}
                      rows={rows}
                      previous={previous}
                      setPage={navigate}
                      onOpenData={openDashboardData}
                      posts={visiblePosts}
                      websiteRealtime={source.websiteRealtime}
                      monthlyPosts={source.mode === 'live' ? source.monthlyPosts : data.posts}
                      onSelect={setPost}
                      onMetric={setMetric}
                    /></VisitedPanel>
                  <VisitedPanel active={page === 'Performance'} retainCharts><AnalyticsReady ready={source.ready} error={source.error}><ChartBoundary><StablePerformance
                      navigation={dashboardJump?.page === 'Performance' ? dashboardJump : null}
                      rows={rows}
                      previous={previous}
                      data={analyticsData}
                      loading={source.detailsPending}
                      range={range}
                      unit={unit}
                      live={source.mode === 'live'}
                      websiteConnection={source.sourceStatus.find(
                        (s) => s.channel === 'Website',
                      )}
                      websiteRealtime={source.websiteRealtime}
                      tables={source.tables}
                    /></ChartBoundary></AnalyticsReady></VisitedPanel>
                  {page === 'Content Intelligence' && (
                    <ContentIntelligence
                      data={analyticsData}
                      unit={unit}
                      range={range}
                      onSelect={setPost}
                      loading={source.detailsPending}
                      error={source.error}
                    />
                  )}
                  {page === 'Audience' && (
                    <AudiencePage
                      range={range}
                      rows={rows}
                      previous={previous}
                      live={source.mode === 'live'}
                      tables={source.tables}
                      loading={source.detailsPending}
                    />
                  )}
                  {page === 'Email Marketing' && <EmailMarketing />}
                  {page === 'Website' && (
                    <AnalyticsReady ready={source.ready} error={source.error}><WebsitePage
                      rows={rows}
                      previous={previous}
                      live={source.mode === 'live'}
                      status={source.sourceStatus.find(
                        (s) => s.channel === 'Website',
                      )}
                      realtime={source.websiteRealtime}
                      range={range}
                      reports={source.mode === 'live' && <AnalyticsReady ready={source.detailsReady} error={source.error}><SourceReports tables={source.tables} group="website" archive={false} title="Website activity details" /></AnalyticsReady>}
                    /></AnalyticsReady>
                  )}
                  {page === 'Reviews' && <Reviews
                    range={range}
                    timezone={data.settings.timezone}
                    navigation={dashboardJump?.page === 'Reviews' ? dashboardJump : null}
                  />}
                  {page === 'Google Business' && source.mode === 'live' && (
                    <AnalyticsReady ready={source.detailsReady} error={source.error}><SourceReports
                      tables={source.tables}
                      group="google"
                      archive={false}
                      daily={rows}
                      title="Google Business reports"
                    /></AnalyticsReady>
                  )}
                  {page === 'Inbox' && (
                    <CommunityPage
                      mode="inbox"
                      range={range}
                      timezone={data.settings.timezone}
                      onLoadState={setCommunityLoad}
                    />
                  )}
                  {page === 'Insights' && (
                    <AnalyticsReady ready={source.detailsReady} error={source.error}><InsightsPage
                      live={source.mode === 'live'}
                      rows={rows}
                      previous={previous}
                      posts={visiblePosts}
                      onNavigate={navigate}
                    /></AnalyticsReady>
                  )}
                  {page === 'Comparisons' && (
                    <AnalyticsReady ready={source.detailsReady} error={source.error}><ComparisonsPage
                      range={range}
                      rows={rows}
                      previous={previous}
                    /></AnalyticsReady>
                  )}
                  {page === 'Reports' && (
                    <ReportsPage data={data} range={range} unit={unit} />
                  )}
                  <VisitedPanel active={page === 'Data Center'}><Suspense fallback={<p role="status">Opening Data Center…</p>}><DataCenter tables={source.tables} rows={rows} statuses={source.sourceStatus} range={range} ready={data.ready} busy={syncBusy} sync={syncState} section={dataCenterSection} onSectionChange={setDataCenterSection} onRangeChange={value=>{setCustom(value);setDate('Custom Range');setComparison('No Comparison');}} notify={data.notify}/></Suspense></VisitedPanel>
                  {page === 'Settings' && (
                    <AdminGate title="Settings">
                      <SettingsPage data={data} />
                    </AdminGate>
                  )}
                </div>
                <footer className="page-footer">
                  <span>
                    YSABEL SOCIETY <i /> DIGITAL INTELLIGENCE
                  </span>
                  <span>
                    App developed and created by{' '}
                    <a
                      href="https://arberhalili.com"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      arberhalili.com
                    </a>
                  </span>
                </footer>
              </div>
            </main>
            <CommandDialog
              open={command}
              onOpenChange={setCommand}
              title="Ysabel Society command search"
              description="Navigate, search content, or create a report."
            >
              <Command>
                <CommandInput placeholder="Where would you like to go?" />
                <CommandList>
                  <CommandEmpty>No matching pages or content.</CommandEmpty>
                  <CommandGroup heading="Workspace">
                    {names.filter(n => !['Connections','Data Sources'].includes(n)).map((n) => (
                      <CommandItem
                        key={n}
                        value={'Go to ' + n}
                        onSelect={() => navigate(n)}
                      >
                        {n}
                        <ArrowUpRight size={13} />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  <CommandGroup heading="Content">
                    {data.posts.map((p) => (
                      <CommandItem
                        key={p.id}
                        value={p.title + ' ' + p.platform + ' ' + p.campaign}
                        onSelect={() => {
                          setPost(p);
                          setCommand(false);
                        }}
                      >
                        {p.title}
                        <small>{p.platform}</small>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  <CommandGroup heading="Actions">
                    <CommandItem
                      onSelect={() => {
                        setExportOpen(true);
                        setCommand(false);
                      }}
                    >
                      Create an export
                    </CommandItem>
                    {dateOptions.map((d) => (
                      <CommandItem
                        key={d}
                        value={'Date range ' + d}
                        onSelect={() => {
                          setDate(d);
                          setCommand(false);
                        }}
                      >
                        Change date range: {d}
                      </CommandItem>
                    ))}
                    <CommandItem onSelect={() => navigate('Data Center')}>
                      Data Center / Refresh & imports
                    </CommandItem>
                  </CommandGroup>
                </CommandList>
              </Command>
            </CommandDialog>
            <Dialog open={!!metric} onOpenChange={(v) => !v && setMetric(null)}>
              <DialogContent className="metric-dialog">
                <DialogHeader>
                  <DialogTitle>
                    {METRICS.find((m) => m.key === metric)?.label}
                  </DialogTitle>
                  <DialogDescription>
                    {METRICS.find((m) => m.key === metric)?.source}
                  </DialogDescription>
                </DialogHeader>
                <strong className="metric-detail-value">
                  {metric
                    ? metricAvailable(rows, metric)
                      ? compact(total(rows, metric as any))
                      : 'Not supplied'
                    : ''}
                </strong>
                <p className="muted">
                  {METRICS.find((m) => m.key === metric)?.definition}
                </p>
                <div className="availability-row">
                  <span>Selected period</span>
                  <span>
                    {range.start} — {range.end}
                  </span>
                </div>
                <div className="availability-row">
                  <span>Comparison value</span>
                  <span>
                    {metric && metricAvailable(previous, metric)
                      ? compact(total(previous, metric as any))
                      : 'No comparison selected'}
                  </span>
                </div>
                <p className="footnote">
                  {source.mode === 'live'
                    ? 'Connected observations only. Unavailable measures stay blank in CSV exports.'
                    : 'Deterministic demo observations. All source counts remain accessible in CSV exports.'}
                </p>
              </DialogContent>
            </Dialog>
            <VisitedPanel active={!!post}><PostDetail
              post={
                post ? (data.posts.find((p) => p.id === post.id) ?? post) : null
              }
              onClose={() => setPost(null)}
              data={data}
            /></VisitedPanel>
            <VisitedPanel active={exportOpen}><ExportDialog
              open={exportOpen}
              onClose={() => setExportOpen(false)}
              rows={rows}
              posts={visiblePosts}
              range={range}
              unit={unit}
              mode={source.mode}
            /></VisitedPanel>
            {data.notice && (
              <div className="toast" role="status">
                <Check size={15} />
                {data.notice}
              </div>
            )}
          </SidebarProvider>
        </TooltipProvider></SourceStatusContext.Provider>
      </div>
    </>
  );
}
function InfoSymbol() {
  return <span className="pill">NOTE</span>;
}


function AnalyticsReady({ready,error,children}:{ready:boolean;error?:string;children:import('react').ReactNode}) {
  return ready ? <>{children}</> : <p role={error ? 'alert' : 'status'} className="muted">{error ? 'Source data could not be loaded. Reconnecting automatically…' : 'Loading source data…'}</p>;
}
