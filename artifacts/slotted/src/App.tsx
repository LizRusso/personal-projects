import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ClerkProvider, Show, SignIn, SignUp, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/shared/keys';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import {
  useAcceptTeamInvite, useClaimDemoWorkspace, useClaimTrade, useCreateBusiness,
  useCreateShift, useCreateTeamInvite, useCreateTimeOffRequest, useCreateTradeRequest,
  useCreateOpenShift, useListOpenShifts, useClaimOpenShift, useMarkShiftOpen,
  useDecideRequest, useDeleteShift, useGetAvailability, useGetCurrentUser,
  useGetDashboardSummary, useGetSchedule, useListMyShifts, useListRequests, useListTeam,
  usePublishSchedule, useUpdateAvailability, useUpdateShift, useUpdateTeamMemberTitle,
  getGetCurrentUserQueryKey, getGetDashboardSummaryQueryKey, getGetScheduleQueryKey,
  getGetAvailabilityQueryKey, getListMyShiftsQueryKey, getListRequestsQueryKey, getListTeamQueryKey,
  getListOpenShiftsQueryKey, exportTimesheetCsv,
  useListTradeEligibleShifts, getListTradeEligibleShiftsQueryKey,
  type Shift, type TeamMember, type ScheduleRequest, type Availability,
} from '@workspace/api-client-react';
import {
  AlertTriangle, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, CheckCircle2, Download,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Copy, FileClock, LayoutDashboard,
  LogOut, Menu, Plus, Send, Settings2, ShieldCheck, Sparkles, Store, Users, X, XCircle,
} from 'lucide-react';
import {
  Link, Redirect, Route, Switch, Router as WouterRouter, useLocation, useSearch,
} from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#283442',
    colorForeground: '#283442',
    colorMutedForeground: '#68717c',
    colorDanger: '#b84038',
    colorBackground: '#fffdf8',
    colorInput: '#f8f5ed',
    colorInputForeground: '#283442',
    colorNeutral: '#283442',
    fontFamily: 'DM Sans',
    borderRadius: '0.75rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#fffdf8] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-[0_24px_70px_-32px_rgba(40,52,66,.25)]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#283442] font-semibold tracking-tight',
    headerSubtitle: 'text-[#68717c]',
    socialButtonsRoot: 'hidden',
    socialButtons: 'hidden',
    socialButtonsBlockButtonText: 'text-[#283442] font-semibold',
    dividerRow: 'hidden',
    formFieldLabel: 'text-[#384653] font-semibold',
    footerActionLink: 'text-[#384653] font-semibold underline-offset-4',
    footerActionText: 'text-[#68717c]',
    dividerText: 'text-[#68717c]',
    identityPreviewEditButton: 'text-[#384653]',
    formFieldSuccessText: 'text-[#3e7658]',
    alertText: 'text-[#7b332e]',
    logoBox: 'mb-2',
    logoImage: 'h-8',
    socialButtonsBlockButton: 'rounded-xl border-[#e4dfd4] bg-[#fffdf8]',
    formButtonPrimary: 'rounded-xl bg-[#283442] font-semibold text-white shadow-none hover:bg-[#354558]',
    formFieldInput: 'rounded-xl border-[#e4dfd4] bg-[#f8f5ed] text-[#283442]',
    footerAction: 'border-t border-[#ece7dc]',
    dividerLine: 'bg-[#e4dfd4]',
    alert: 'rounded-xl',
    otpCodeFieldInput: 'rounded-lg border-[#e4dfd4] bg-[#f8f5ed]',
    formFieldRow: 'gap-1.5',
    main: 'gap-4',
  },
};

function ClerkCacheSync() {
  const { addListener } = useClerk();
  const client = useQueryClient();
  useEffect(() => {
    let previous: string | null | undefined;
    return addListener(({ user }) => {
      const next = user?.id ?? null;
      if (previous !== undefined && previous !== next) client.clear();
      previous = next;
    });
  }, [addListener, client]);
  return null;
}

function RoutedBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

const daysFrom = (date: Date) => Array.from({ length: 7 }, (_, i) => {
  const d = new Date(date);
  d.setDate(d.getDate() + i);
  return d;
});
function mondayOf(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
function dateKey(d: Date) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function dateLabel(value: string | Date, options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) {
  const d = typeof value === 'string' ? new Date(`${value.slice(0, 10)}T12:00:00`) : value;
  return new Intl.DateTimeFormat('en-US', options).format(d);
}
function weekRange(weekStart: string) {
  const begin = new Date(`${weekStart}T12:00:00`);
  const end = new Date(begin);
  end.setDate(end.getDate() + 6);
  return `${dateLabel(begin, { month: 'short', day: 'numeric' })} – ${dateLabel(end, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}
function addWeek(weekStart: string, amount: number) {
  const d = new Date(`${weekStart}T12:00:00`);
  d.setDate(d.getDate() + amount * 7);
  return dateKey(d);
}
function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase();
}
function StatusPill({ status }: { status: string }) {
  const style = status === 'approved' || status === 'active' || status === 'published'
    ? 'bg-[#e6efe7] text-[#3e7658]'
    : status === 'denied' ? 'bg-[#f7e9e6] text-[#a34238]'
      : status === 'invited' || status === 'pending' || status === 'draft'
        ? 'bg-[#f4eedc] text-[#8a6a20]' : 'bg-muted text-muted-foreground';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${style}`}>{status}</span>;
}
function Notice({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return <div role="status" className="fixed bottom-5 right-5 z-[80] flex max-w-sm items-center gap-3 rounded-xl bg-primary px-4 py-3 text-sm text-primary-foreground shadow-xl">
    <CheckCircle2 size={17} /> <span>{children}</span>
    <button aria-label="Dismiss notice" onClick={onClose} className="ml-2 opacity-75 hover:opacity-100" data-testid="button-dismiss-notice"><X size={15} /></button>
  </div>;
}
function LoadingBlock({ label = 'Getting things in order' }: { label?: string }) {
  return <div className="space-y-4 animate-pulse" aria-label={label} data-testid="loading-state">
    <div className="h-7 w-56 rounded-lg bg-muted" /><div className="h-4 w-80 rounded bg-muted" />
    <div className="mt-8 grid gap-4 md:grid-cols-3"><div className="h-28 rounded-2xl bg-muted" /><div className="h-28 rounded-2xl bg-muted" /><div className="h-28 rounded-2xl bg-muted" /></div>
    <div className="h-52 rounded-2xl bg-muted" />
  </div>;
}
function ErrorState({ onRetry, message = 'We couldn’t load this just now.' }: { onRetry: () => void; message?: string }) {
  return <div className="surface p-8 text-center" data-testid="error-state">
    <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-[#f7e9e6] text-[#a34238]"><CircleHelp size={20} /></div>
    <p className="font-semibold">{message}</p><p className="mt-1 text-sm text-muted-foreground">Your work is still here. Give it another try.</p>
    <button className="btn-secondary mt-5" onClick={onRetry} data-testid="button-retry">Try again</button>
  </div>;
}

function Brand({ dark = false }: { dark?: boolean }) {
  return <Link href="/" className="inline-flex items-center gap-2.5" data-testid="link-brand">
    <img src={`${basePath}/logo.svg`} alt="" className="h-8 w-8" />
    <span className={`display-font text-[22px] font-extrabold tracking-[-.06em] ${dark ? 'text-white' : 'text-foreground'}`}>ReMise<span className="text-[#a9c855]">.</span></span>
  </Link>;
}

function PublicHome() {
  return <main className="min-h-[100dvh] overflow-hidden bg-background text-foreground">
    <header className="mx-auto flex max-w-[1260px] items-center justify-between px-5 py-5 md:px-9">
      <Brand />
      <nav className="flex items-center gap-2" aria-label="Account">
        <Link href="/sign-in" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground" data-testid="link-sign-in">Sign in</Link>
        <Link href="/sign-up" className="btn-primary" data-testid="link-get-started">Get started <ArrowUpRight size={16} /></Link>
      </nav>
    </header>
    <section className="mx-auto grid max-w-[1260px] items-center gap-12 px-5 pb-20 pt-10 md:grid-cols-[1.05fr_.95fr] md:px-9 md:pb-28 md:pt-16">
      <div className="animate-rise">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#dce5c5] bg-[#eff3e5] px-3.5 py-2 text-xs font-semibold text-[#4c6030]"><span className="h-2 w-2 rounded-full bg-[#a9c855]" /> Schedules that work like your shop does</div>
        <h1 className="display-font max-w-[670px] text-[clamp(3.5rem,8vw,6.6rem)] font-extrabold leading-[.98]">ReMise</h1>
        <p className="mt-7 max-w-[510px] text-lg leading-8 text-muted-foreground">Your shifts, en place.</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/sign-up" className="btn-primary px-5 py-3" data-testid="link-start-scheduling">Start scheduling <ArrowRight size={16} /></Link>
          <span className="text-sm text-muted-foreground">For the places that know your name.</span>
        </div>
        <div className="mt-12 flex items-center gap-3 border-t border-border pt-5 text-sm text-muted-foreground"><ShieldCheck size={17} className="text-[#718b3e]" /> Thoughtful scheduling for real-world teams</div>
      </div>
      <div className="relative animate-rise animate-delay-1">
        <div className="absolute -right-6 -top-6 h-36 w-36 rounded-full bg-[#e7edda]" />
        <div className="absolute -bottom-7 -left-5 h-28 w-28 rounded-full border-[18px] border-[#e9dfc8]" />
        <div className="relative rotate-[1deg] rounded-[28px] border border-[#e7e0d3] bg-[#fffdf8] p-4 shadow-[0_30px_80px_-35px_rgba(40,52,66,.28)] md:p-6">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div><p className="text-xs font-semibold text-muted-foreground">WEEK AT A GLANCE</p><p className="display-font mt-1 text-xl font-bold">Your shop, covered.</p></div>
            <div className="flex gap-1"><span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-lg border border-border text-muted-foreground"><ChevronLeft size={15} /></span><span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-lg border border-border text-muted-foreground"><ChevronRight size={15} /></span></div>
          </div>
          <div className="mt-4 grid grid-cols-[86px_repeat(5,1fr)] gap-x-2 text-center">
            <div /><div className="text-[10px] font-bold uppercase text-muted-foreground">Mon</div><div className="text-[10px] font-bold uppercase text-muted-foreground">Tue</div><div className="text-[10px] font-bold uppercase text-muted-foreground">Wed</div><div className="text-[10px] font-bold uppercase text-muted-foreground">Thu</div><div className="text-[10px] font-bold uppercase text-muted-foreground">Fri</div>
            {['team-a', 'team-b', 'team-c'].map((row, i) => <div key={row} className="col-span-6 grid grid-cols-[86px_repeat(5,1fr)] items-center gap-x-2 border-t border-[#eee9df] py-3 text-left">
              <div className="flex items-center gap-2"><span className={`grid h-7 w-7 place-items-center rounded-full text-[9px] font-bold ${i === 0 ? 'bg-[#e7edda] text-[#4e6330]' : i === 1 ? 'bg-[#f3e6d8] text-[#875c39]' : 'bg-[#e3e9eb] text-[#45606b]'}`}><Users size={12} /></span><span className="truncate text-[10px] font-semibold">Team</span></div>
              {Array.from({ length: 5 }, (_, day) => {
                const active = (i + day) % 3 !== 1;
                return <div key={day} className="flex min-h-[48px] items-center justify-center">{active && <div className={`h-8 w-full rounded-lg ${i === 0 ? 'bg-[#edf1e2]' : i === 1 ? 'bg-[#f5e9dd]' : 'bg-[#e8edef]'}`} />}</div>;
              })}
            </div>)}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-[#f6f4ed] px-3 py-2.5"><span className="flex items-center gap-2 text-xs font-semibold"><span className="h-2 w-2 rounded-full bg-[#a9c855]" /> Everyone’s week, in one place</span><span className="text-[10px] text-muted-foreground">At a glance</span></div>
        </div>
      </div>
    </section>
    <section className="bg-[#e9eddf] px-5 py-14 md:px-9 md:py-20">
      <div className="mx-auto grid max-w-[1180px] gap-8 md:grid-cols-[.8fr_1.2fr] md:items-end">
        <div><p className="eyebrow text-[#617246]">BUILT FOR THE EVERYDAY</p><h2 className="display-font mt-3 max-w-[440px] text-4xl font-extrabold leading-tight md:text-5xl">Good shifts make good days.</h2></div>
        <p className="max-w-[560px] text-base leading-7 text-[#59624f]">The best schedule is the one nobody has to chase. ReMise keeps the plan clear for the people running the place and the people who make it work.</p>
      </div>
      <div className="mx-auto mt-10 grid max-w-[1180px] gap-4 md:grid-cols-3">
        {[
          { n: '01', icon: CalendarDays, title: 'See the whole week', copy: 'Build shifts in one calm, clear view. Know what’s covered before Monday comes around.' },
          { n: '02', icon: Users, title: 'Keep your people close', copy: 'Invite your team, check availability, and get requests out of the group chat.' },
          { n: '03', icon: Clock3, title: 'Everyone knows when', copy: 'Publish the plan and give your team one reliable place to check what’s next.' },
        ].map(({ n, icon: Icon, title, copy }) => <article key={n} className="rounded-2xl border border-[#d9dfcc] bg-[#f6f6ef] p-6 md:p-7">
          <div className="flex items-center justify-between"><span className="font-mono text-xs text-[#768265]">{n} / 03</span><Icon size={20} className="text-[#627843]" /></div>
          <h3 className="display-font mt-8 text-xl font-bold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#697061]">{copy}</p>
        </article>)}
      </div>
    </section>
    <section className="mx-auto flex max-w-[1260px] flex-col items-start justify-between gap-6 px-5 py-16 md:flex-row md:items-center md:px-9 md:py-20">
      <div><p className="eyebrow">A BETTER WEEK STARTS HERE</p><h2 className="display-font mt-2 text-3xl font-extrabold md:text-4xl">Spend less time sorting. More time open.</h2></div>
      <Link href="/sign-up" className="btn-primary px-5 py-3" data-testid="link-create-account">Create your account <ArrowUpRight size={16} /></Link>
    </section>
    <footer className="border-t border-border px-5 py-6 md:px-9"><div className="mx-auto flex max-w-[1260px] items-center justify-between"><Brand /><span className="text-xs text-muted-foreground">The week, a little more in sync.</span></div></footer>
  </main>;
}

const managerNav = [
  { href: '/app', label: 'Overview', icon: LayoutDashboard },
  { href: '/schedule', label: 'Schedule', icon: CalendarDays },
  { href: '/team', label: 'Team', icon: Users },
  { href: '/requests', label: 'Requests', icon: FileClock },
];
const employeeNav = [
  { href: '/app', label: 'Overview', icon: LayoutDashboard },
  { href: '/my-shifts', label: 'My shifts', icon: CalendarDays },
  { href: '/availability', label: 'Availability', icon: Clock3 },
  { href: '/requests', label: 'Requests', icon: FileClock },
];

function AppShell({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useGetCurrentUser();
  const { signOut } = useClerk();
  const [open, setOpen] = useState(false);
  const [location] = useLocation();
  const nav = user?.role === 'employee' ? employeeNav : managerNav;
  if (isLoading) return <div className="min-h-[100dvh] bg-background p-8"><LoadingBlock /></div>;
  if (!user) return <div className="p-8"><ErrorState onRetry={() => window.location.reload()} message="We couldn’t find your ReMise account." /></div>;
  return <div className="min-h-[100dvh] bg-background">
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col bg-sidebar text-sidebar-foreground md:flex">
      <div className="px-6 pb-8 pt-7"><Brand dark /></div>
      <div className="mx-4 mb-7 rounded-xl border border-sidebar-border bg-sidebar-accent/60 px-3.5 py-3" data-testid="text-workspace-name">
        <p className="text-[10px] font-bold uppercase tracking-[.14em] text-sidebar-foreground/55">YOUR WORKSPACE</p>
        <p className="mt-1 flex items-center gap-2 truncate text-sm font-semibold"><Store size={14} className="shrink-0 text-[#c6dc85]" />{user.business?.name ?? 'Your workspace'}</p>
      </div>
      <p className="px-6 pb-2 text-[10px] font-bold uppercase tracking-[.16em] text-sidebar-foreground/45">{user.role === 'employee' ? 'MY WORK' : 'MANAGE'}</p>
      <nav className="space-y-1 px-3" aria-label="Main navigation">
        {nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition ${location === href ? 'bg-sidebar-primary text-sidebar-primary-foreground' : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground'}`} data-testid={`nav-${label.toLowerCase().replaceAll(' ', '-')}`}><Icon size={17} strokeWidth={1.8} />{label}</Link>)}
      </nav>
      <div className="mt-auto px-4 pb-5">
        <div className="mb-4 rounded-xl border border-sidebar-border bg-sidebar-accent/50 p-3.5"><p className="text-xs font-semibold">A good week starts clear.</p><p className="mt-1 text-[11px] leading-4 text-sidebar-foreground/55">Your team’s schedule lives here.</p></div>
        <button onClick={() => signOut({ redirectUrl: basePath || '/' })} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent" data-testid="button-sign-out"><LogOut size={16} /> Sign out</button>
      </div>
    </aside>
    <header className="sticky top-0 z-30 flex h-[66px] items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:hidden">
      <Brand /><button aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-xl border border-border" onClick={() => setOpen(!open)} data-testid="button-mobile-menu">{open ? <X size={19} /> : <Menu size={19} />}</button>
    </header>
    {open && <div className="fixed inset-0 z-50 bg-sidebar p-5 text-sidebar-foreground md:hidden">
      <div className="flex items-center justify-between pb-8"><Brand dark /><button aria-label="Close menu" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-xl border border-sidebar-border" data-testid="button-mobile-menu-close"><X size={18} /></button></div>
      <p className="mb-5 text-sm font-semibold">{user.business?.name ?? 'Your workspace'}</p>
      <nav className="space-y-2">{nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-xl px-4 py-3 ${location === href ? 'bg-sidebar-primary text-sidebar-primary-foreground' : 'hover:bg-sidebar-accent'}`} data-testid={`mobile-nav-${label.toLowerCase().replaceAll(' ', '-')}`}><Icon size={18} />{label}</Link>)}</nav>
      <button onClick={() => signOut({ redirectUrl: basePath || '/' })} className="mt-8 flex items-center gap-3 rounded-xl px-4 py-3 text-sm" data-testid="button-mobile-sign-out"><LogOut size={17} /> Sign out</button>
    </div>}
    <main className="mx-auto max-w-[1440px] px-4 pb-12 pt-7 md:ml-[248px] md:px-8 md:pt-9 xl:px-11">
      <div className="mb-7 hidden items-center justify-between md:flex">
        <div><p className="text-sm text-muted-foreground">{dateLabel(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}</p><p className="mt-1 text-xs text-muted-foreground">{user.name} · <span className="capitalize">{user.role}</span></p></div>
        <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-[#e5ebd8] text-[10px] font-bold text-[#526439]">{initials(user.name || user.email)}</span><span className="max-w-[170px] truncate text-xs font-semibold">{user.name || user.email}</span><ChevronDown size={14} className="text-muted-foreground" /></div>
      </div>
      {children}
    </main>
  </div>;
}

function Dashboard() {
  const { data: user, isLoading: userLoading } = useGetCurrentUser();
  const [businessName, setBusinessName] = useState('');
  const [notice, setNotice] = useState('');
  const client = useQueryClient();
  const weekStart = dateKey(mondayOf());
  const summary = useGetDashboardSummary({ weekStart }, { query: { queryKey: getGetDashboardSummaryQueryKey({ weekStart }), enabled: !!user?.business && user?.role === 'manager', refetchInterval: 15000 } });
  const createBusiness = useCreateBusiness();
  const claimDemo = useClaimDemoWorkspace();
  const refreshUser = () => client.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
  const handleBusiness = (e: FormEvent) => { e.preventDefault(); if (!businessName.trim()) return; createBusiness.mutate({ data: { name: businessName.trim() } }, { onSuccess: () => { setBusinessName(''); refreshUser(); } }); };
  const setupWorkspace = !user?.business;
  if (userLoading) return <LoadingBlock />;
  if (summary.isLoading && !setupWorkspace) return <LoadingBlock />;
  if (summary.isError && !setupWorkspace) return <ErrorState onRetry={() => summary.refetch()} />;
  if (setupWorkspace) return <div className="mx-auto max-w-3xl animate-rise">
    <p className="eyebrow">A PLACE FOR YOUR PEOPLE</p><h1 className="display-font mt-2 text-4xl font-extrabold">Let’s set up your workspace.</h1>
    <p className="mt-3 max-w-xl leading-7 text-muted-foreground">Create a home for your schedule and invite your team when you’re ready.</p>
    <form onSubmit={handleBusiness} className="surface soft-shadow mt-8 max-w-xl p-6 md:p-8">
      <label className="mb-2 block text-sm font-semibold" htmlFor="workspace-name">Business name</label>
      <input id="workspace-name" className="field" placeholder="e.g. The Corner Room" value={businessName} onChange={e => setBusinessName(e.target.value)} required maxLength={120} data-testid="input-business-name" />
      <button className="btn-primary mt-4 w-full" disabled={createBusiness.isPending} data-testid="button-create-business">{createBusiness.isPending ? 'Setting up…' : 'Create workspace'} <ArrowRight size={16} /></button>
      {createBusiness.isError && <p className="mt-3 text-sm text-destructive" role="alert">Couldn’t create your workspace. Please try again.</p>}
    </form>
    {import.meta.env.DEV && <div className="mt-5 max-w-xl rounded-2xl border border-dashed border-border p-5">
      <p className="text-sm font-semibold">Just looking around?</p><p className="mt-1 text-sm text-muted-foreground">Connect to the development sample workspace to explore.</p>
      <button className="btn-secondary mt-4" disabled={claimDemo.isPending} onClick={() => claimDemo.mutate(undefined, { onSuccess: refreshUser })} data-testid="button-claim-demo">{claimDemo.isPending ? 'Connecting…' : 'Use sample workspace'} <ArrowRight size={15} /></button>
      {claimDemo.isError && <p className="mt-2 text-sm text-destructive" role="alert">The sample workspace isn’t available right now.</p>}
    </div>}
  </div>;
  if (user?.role === 'employee') return <EmployeeDashboard />;
  return <div className="animate-rise">
    <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
      <div><p className="eyebrow">MANAGER OVERVIEW</p><h1 className="display-font mt-2 text-4xl font-extrabold">Good to see you, {user?.name?.split(' ')[0] || 'there'}.</h1><p className="mt-2 text-sm text-muted-foreground">Here’s how the week is shaping up.</p></div>
      <Link href="/schedule" className="btn-primary self-start sm:self-auto" data-testid="link-build-schedule"><Plus size={16} /> Build schedule</Link>
    </div>
    <div className="mt-8 flex items-center justify-between"><div><p className="text-sm font-semibold">This week</p><p className="mt-1 text-sm text-muted-foreground">{weekRange(weekStart)}</p></div><StatusPill status={summary.data?.published ? 'published' : 'draft'} /></div>
    <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[
        { label: 'Shifts on the board', value: summary.data?.shiftCount ?? '—', icon: CalendarDays, accent: 'bg-[#edf1e2] text-[#617843]' },
        { label: 'Hours scheduled', value: summary.data?.scheduledHours ?? '—', icon: Clock3, accent: 'bg-[#f4eadf] text-[#8b6441]' },
        { label: 'Team members', value: summary.data?.employeeCount ?? '—', icon: Users, accent: 'bg-[#e7edef] text-[#4e6b73]' },
        { label: 'Requests to review', value: summary.data?.pendingRequests ?? '—', icon: FileClock, accent: 'bg-[#f3e8e4] text-[#a45b4f]' },
      ].map(({ label, value, icon: Icon, accent }) => <div key={label} className="surface p-5">
        <div className="flex items-start justify-between"><span className="text-sm text-muted-foreground">{label}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${accent}`}><Icon size={17} /></span></div>
        <p className="display-font mt-4 text-3xl font-extrabold" data-testid={`metric-${label.toLowerCase().replaceAll(' ', '-')}`}>{value}</p>
      </div>)}
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-[.8fr_1.2fr]">
      <Link href="/schedule" className={`surface flex items-center justify-between p-5 ${summary.data?.urgentOpenShiftCount ? 'border-red-300 bg-red-50' : ''}`} data-testid="card-open-shift-summary">
        <div><p className="text-sm font-semibold">Unfilled open shifts</p><p className="display-font mt-2 text-3xl font-extrabold">{summary.data?.openShiftCount ?? 0}</p>{!!summary.data?.urgentOpenShiftCount && <p className="mt-1 text-xs font-bold text-red-700">{summary.data.urgentOpenShiftCount} urgent</p>}</div>
        <div className={`grid h-10 w-10 place-items-center rounded-xl ${summary.data?.urgentOpenShiftCount ? 'bg-red-100 text-red-700' : 'bg-muted text-muted-foreground'}`}><AlertTriangle size={18} /></div>
      </Link>
      {!!summary.data?.recentClaims.length && <section className="surface p-5" data-testid="list-recent-open-shift-claims"><h2 className="text-sm font-semibold">Recently claimed</h2><div className="mt-2 divide-y divide-border">{summary.data.recentClaims.map(claim => <p key={claim.shiftId} className="py-2 text-xs text-muted-foreground"><strong className="text-foreground">Claimed by {claim.memberName}</strong> · {claim.position} · {dateLabel(claim.date)} at {new Date(claim.claimedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>)}</div></section>}
    </div>
    <section className="surface mt-4 p-5 md:flex md:items-center md:justify-between" data-testid="card-labor-summary">
      <div><p className="eyebrow">WEEKLY LABOR</p><h2 className="display-font mt-1 text-2xl font-bold">{formatCurrency(summary.data?.laborCostCents ?? 0)}</h2><p className="mt-1 text-sm text-muted-foreground">Estimated labor cost, including overtime premium</p>{!!summary.data?.missingRateCount && <p className="mt-2 text-xs font-semibold text-amber-700">{summary.data.missingRateCount} {summary.data.missingRateCount === 1 ? 'person has' : 'people have'} no pay rate set; cost excludes their shifts.</p>}</div>
      <div className="mt-4 grid grid-cols-3 gap-4 text-center md:mt-0"><div><p className="text-lg font-bold">{hoursLabel(summary.data?.totalHours ?? 0)}</p><p className="text-[11px] text-muted-foreground">Hours</p></div><div><p className="text-lg font-bold">{hoursLabel(summary.data?.overtimeHours ?? 0)}</p><p className="text-[11px] text-muted-foreground">Overtime hrs</p></div><div><p className="text-lg font-bold">{hoursLabel(summary.data?.unfilledHours ?? 0)}</p><p className="text-[11px] text-muted-foreground">Unfilled hrs</p></div></div>
    </section>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.45fr_.8fr]">
      <div className="surface p-5 md:p-6">
        <div className="flex items-center justify-between"><div><p className="eyebrow">THE WEEK AHEAD</p><h2 className="display-font mt-1 text-xl font-bold">{summary.data?.shiftCount ? 'Your schedule is taking shape.' : 'No shifts yet. Enjoy the peace while it lasts.'}</h2></div><Link href="/schedule" className="rounded-lg p-2 text-muted-foreground hover:bg-muted" aria-label="Open schedule" data-testid="link-overview-schedule"><ArrowUpRight size={18} /></Link></div>
        <div className="mt-6 grid grid-cols-7 gap-1 text-center">{daysFrom(new Date(`${weekStart}T12:00:00`)).map(day => <div key={dateKey(day)} className="rounded-xl bg-background px-1 py-3"><p className="text-[10px] font-bold uppercase text-muted-foreground">{dateLabel(day, { weekday: 'short' })}</p><p className="mt-1 text-lg font-semibold">{day.getDate()}</p><div className="mx-auto mt-2 h-1.5 w-1.5 rounded-full bg-[#bccf89]" /></div>)}</div>
        {!summary.data?.shiftCount && <div className="mt-4 rounded-xl border border-dashed border-border bg-background p-4 text-center text-sm text-muted-foreground">A clear week is a good place to start. Add the first shift when you’re ready.</div>}
      </div>
      <div className="rounded-2xl bg-[#293744] p-6 text-[#f7f5ef]">
        <div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#b3c28c]">A QUICK NEXT STEP</p><h2 className="display-font mt-3 text-2xl font-bold">{summary.data?.pendingRequests ? 'Your team needs a reply.' : 'Keep your team in the loop.'}</h2></div><Sparkles size={19} className="text-[#c9dc8d]" /></div>
        <p className="mt-3 text-sm leading-6 text-white/65">{summary.data?.pendingRequests ? `${summary.data.pendingRequests} request${summary.data.pendingRequests === 1 ? '' : 's'} waiting in the inbox.` : 'Invite your people so they can share availability and see their shifts.'}</p>
        <Link href={summary.data?.pendingRequests ? '/requests' : '/team'} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#d7e7a7] hover:text-white" data-testid="link-next-step">{summary.data?.pendingRequests ? 'Review requests' : 'Invite your team'} <ArrowRight size={15} /></Link>
      </div>
    </div>
    {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
  </div>;
}

function EmployeeDashboard() {
  const { data: user } = useGetCurrentUser();
  const client = useQueryClient();
  const fromDate = dateKey(new Date());
  const shifts = useListMyShifts({ fromDate }, { query: { queryKey: getListMyShiftsQueryKey({ fromDate }) } });
  const openShiftsQuery = useListOpenShifts({ query: { queryKey: getListOpenShiftsQueryKey(), refetchInterval: 15000 } });
  const claimOpenShift = useClaimOpenShift();
  const [notice, setNotice] = useState('');
  const upcoming = shifts.data ?? [];
  if (shifts.isLoading) return <LoadingBlock />;
  if (shifts.isError) return <ErrorState onRetry={() => shifts.refetch()} />;
  return <div className="animate-rise">
    <p className="eyebrow">YOUR WEEK</p><h1 className="display-font mt-2 text-4xl font-extrabold">Hi, {user?.name?.split(' ')[0] || 'there'}.</h1>
    <p className="mt-2 text-sm text-muted-foreground">Your upcoming published shifts, all in one place.</p>
    <div className="mt-8 grid gap-5 xl:grid-cols-[1.4fr_.7fr]">
      <section className="surface p-5 md:p-7">
        <div className="flex items-center justify-between border-b border-border pb-4"><div><p className="eyebrow">UP NEXT</p><h2 className="display-font mt-1 text-xl font-bold">{upcoming.length ? `${upcoming.length} upcoming shift${upcoming.length === 1 ? '' : 's'}` : 'No shifts yet. Enjoy the peace while it lasts.'}</h2></div><CalendarDays className="text-muted-foreground" size={20} /></div>
        {upcoming.length ? <div className="divide-y divide-border">{upcoming.map(shift => <ShiftRow key={shift.id} shift={shift} right={<Link href="/requests" className="btn-secondary px-3 py-2 text-xs">Change shift <ArrowUpRight size={14} /></Link>} />)}</div> : <div className="py-12 text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#edf1e2] text-[#617843]"><CalendarDays size={23} /></div><p className="mt-4 font-semibold">Nothing on the calendar just yet.</p><p className="mt-1 text-sm text-muted-foreground">When your manager publishes the schedule, it’ll show up here.</p></div>}
      </section>
      <section className="surface p-5 md:p-7" data-testid="section-open-shifts">
        <div className="flex items-center justify-between border-b border-border pb-4"><div><p className="eyebrow">PICK UP A SHIFT</p><h2 className="display-font mt-1 text-xl font-bold">Open shifts</h2></div><AlertTriangle size={19} className="text-muted-foreground" /></div>
        {openShiftsQuery.isLoading ? <p className="py-5 text-sm text-muted-foreground">Checking for open shifts…</p> : openShiftsQuery.isError ? <p className="py-5 text-sm text-destructive">Couldn’t load open shifts.</p> : openShiftsQuery.data?.length ? <div className="divide-y divide-border">{openShiftsQuery.data.map(shift => <div key={shift.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between" data-testid={`card-open-shift-${shift.id}`}><div><div className="flex items-center gap-2"><strong className="text-sm">{shift.position}</strong>{shift.isUrgent && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">Urgent</span>}</div><p className="mt-1 text-xs text-muted-foreground">{dateLabel(shift.date)} · {shiftTimeLabel(shift.startTime, shift.endTime)}</p>{shift.note && <p className="mt-1 text-xs text-muted-foreground">{shift.note}</p>}{shift.availabilityWarning && <p className="mt-1 text-xs font-medium text-amber-700">You marked yourself unavailable this day. You can still claim it.</p>}</div><button className="btn-primary px-3 py-2 text-xs" disabled={claimOpenShift.isPending} onClick={() => claimOpenShift.mutate({ id: shift.id }, { onSuccess: result => { client.invalidateQueries({ queryKey: getListOpenShiftsQueryKey() }); client.invalidateQueries({ queryKey: getListMyShiftsQueryKey() }); client.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }); client.invalidateQueries({ queryKey: getGetScheduleQueryKey() }); setNotice([result.availabilityWarning ? 'Shift claimed. You had marked yourself unavailable that day.' : 'Shift claimed. You’re on the schedule.', result.overtimeWarning?.message].filter(Boolean).join(' ')); }, onError: failure => { const data = (failure as { data?: { error?: string } })?.data; setNotice(data?.error || 'Couldn’t claim that shift. It may already be taken.'); openShiftsQuery.refetch(); } })} data-testid={`button-claim-open-shift-${shift.id}`}>Claim</button></div>)}</div> : <p className="py-6 text-sm text-muted-foreground">No open shifts right now.</p>}
      </section>
      <div className="space-y-4">
        <Link href="/availability" className="block rounded-2xl bg-[#293744] p-6 text-[#f7f5ef] transition hover:-translate-y-0.5" data-testid="link-set-availability">
          <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#b3c28c]">MAKE YOURSELF KNOWN</p><h2 className="display-font mt-3 text-2xl font-bold">Set your availability.</h2><p className="mt-2 text-sm leading-6 text-white/65">Let your manager know when you’re free to work.</p><span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#d7e7a7]">Update availability <ArrowRight size={15} /></span>
        </Link>
        <Link href="/requests" className="surface block p-5 hover:bg-muted/40" data-testid="link-employee-requests"><p className="eyebrow">NEED A CHANGE?</p><h3 className="mt-2 font-semibold">Request time off or change a shift.</h3><span className="mt-3 inline-flex items-center gap-2 text-sm font-semibold">Open requests <ArrowRight size={15} /></span></Link>
      </div>
    </div>
    {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
  </div>;
}

function HourlyRateEditor({ member }: { member: TeamMember }) {
  const client = useQueryClient();
  const update = useUpdateTeamMemberTitle();
  const [value, setValue] = useState(member.hourlyRate == null ? '' : member.hourlyRate.toFixed(2));
  const [error, setError] = useState('');
  useEffect(() => setValue(member.hourlyRate == null ? '' : member.hourlyRate.toFixed(2)), [member.hourlyRate]);
  const save = () => {
    if (value.trim() && (!Number.isFinite(Number(value)) || Number(value) < 0 || !/^\d+(\.\d{1,2})?$/.test(value.trim()))) {
      setError('Enter a non-negative rate with up to two decimals.');
      return;
    }
    setError('');
    update.mutate({ id: member.id, data: { hourlyRate: value.trim() ? Number(value) : null } }, {
      onSuccess: () => client.invalidateQueries({ queryKey: getListTeamQueryKey() }),
      onError: () => setError('Couldn’t save this pay rate.'),
    });
  };
  return <div className="flex flex-col items-end gap-1">
    <div className="flex items-center gap-1.5">
      <label className="sr-only" htmlFor={`hourly-rate-${member.id}`}>Hourly rate for {member.name}</label>
      <span className="text-xs text-muted-foreground">$</span>
      <input id={`hourly-rate-${member.id}`} type="number" min="0" step="0.01" value={value} onChange={event => setValue(event.target.value)} placeholder="—" className="w-[78px] rounded-lg border border-border bg-card px-2 py-1.5 text-xs" disabled={update.isPending} data-testid={`input-hourly-rate-${member.id}`} />
      <button type="button" onClick={save} disabled={update.isPending} className="rounded-lg px-2 py-1.5 text-xs font-semibold text-[#526439] hover:bg-[#edf1e2]" data-testid={`button-save-hourly-rate-${member.id}`}>{update.isPending ? 'Saving…' : 'Save'}</button>
    </div>
    {error && <span className="max-w-[160px] text-right text-[10px] text-destructive" role="alert">{error}</span>}
  </div>;
}

function ShiftRow({ shift, right }: { shift: Shift; right?: ReactNode }) {
  return <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between" data-testid={`row-shift-${shift.id}`}>
    <div className="flex items-center gap-3"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#edf1e2] text-[#617843]"><span className="text-xs font-bold">{dateLabel(shift.date, { weekday: 'short' }).slice(0, 2)}</span><span className="text-xs font-semibold">{new Date(`${shift.date}T12:00:00`).getDate()}</span></div><div><p className="font-semibold">{shift.position}</p><p className="mt-1 text-xs text-muted-foreground">{shiftTimeLabel(shift.startTime, shift.endTime)}{shift.memberName ? ` · ${shift.memberName}` : ''}</p></div></div>
    {right || <span className="text-xs font-semibold text-muted-foreground">{dateLabel(shift.date, { month: 'short', day: 'numeric' })}</span>}
  </div>;
}

function shiftTimeLabel(startTime: string, endTime: string) {
  return `${startTime}–${endTime}${endTime <= startTime ? ' (+1 day)' : ''}`;
}

function shiftDurationHours(startTime: string, endTime: string) {
  const [startHour, startMinute] = startTime.split(':').map(Number);
  const [endHour, endMinute] = endTime.split(':').map(Number);
  let duration = endHour * 60 + endMinute - (startHour * 60 + startMinute);
  if (duration <= 0) duration += 24 * 60;
  return duration / 60;
}

function hoursLabel(hours: number) {
  return Number(hours.toFixed(2)).toString();
}

function formatCurrency(cents: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

function WeekSelector({ weekStart, setWeekStart }: { weekStart: string; setWeekStart: (value: string) => void }) {
  return <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1.5">
    <button onClick={() => setWeekStart(addWeek(weekStart, -1))} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-muted" aria-label="Previous week" data-testid="button-previous-week"><ChevronLeft size={17} /></button>
    <span className="min-w-[164px] text-center text-xs font-semibold sm:min-w-[190px]">{weekRange(weekStart)}</span>
    <button onClick={() => setWeekStart(addWeek(weekStart, 1))} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-muted" aria-label="Next week" data-testid="button-next-week"><ChevronRight size={17} /></button>
    <button onClick={() => setWeekStart(dateKey(mondayOf()))} className="hidden rounded-lg px-2 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted sm:block" data-testid="button-this-week">Today</button>
  </div>;
}

function ShiftEditor({ shift, initialDate, employees, onClose, onSaved, onDelete }: { shift?: Shift; initialDate?: string; employees: TeamMember[]; onClose: () => void; onSaved: (overtimeWarning?: string) => void; onDelete?: () => void }) {
  const [memberId, setMemberId] = useState(String(shift?.memberId ?? employees[0]?.id ?? ''));
  const [date, setDate] = useState(shift?.date ?? initialDate ?? dateKey(new Date()));
  const [startTime, setStartTime] = useState(shift?.startTime ?? '09:00');
  const [endTime, setEndTime] = useState(shift?.endTime ?? '17:00');
  const [position, setPosition] = useState(shift?.position ?? '');
  const [note, setNote] = useState(shift?.note ?? '');
  const [error, setError] = useState('');
  const [availabilityConflict, setAvailabilityConflict] = useState<{ employeeName: string; date: string } | null>(null);
  const [openUrgent, setOpenUrgent] = useState(false);
  const client = useQueryClient();
  const create = useCreateShift();
  const update = useUpdateShift();
  const markOpen = useMarkShiftOpen();
  const invalidate = (result?: Shift) => {
    client.invalidateQueries({ queryKey: getGetScheduleQueryKey() });
    client.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
    client.invalidateQueries({ queryKey: getListMyShiftsQueryKey() });
    onSaved(result?.overtimeWarning?.message);
  };
  const pending = create.isPending || update.isPending || markOpen.isPending;
  const save = (overrideAvailability = false) => {
    if (!memberId || !position.trim()) { setError('Choose a teammate and add a shift role.'); return; }
    if (startTime === endTime) { setError('Start and end time can’t be the same. Overnight shifts are okay.'); return; }
    const body = { memberId: Number(memberId), date, startTime, endTime, position: position.trim(), note: note.trim() || undefined, ...(overrideAvailability ? { overrideAvailability: true } : {}) };
    const callbacks = {
      onSuccess: (result: Shift) => invalidate(result),
      onError: (failure: unknown) => {
        const data = (failure as { data?: unknown } | null)?.data;
        const conflict = data && typeof data === 'object' ? data as { code?: string; error?: string; employeeName?: string | null; date?: string | null } : null;
        if (!overrideAvailability && conflict?.code === 'EMPLOYEE_UNAVAILABLE') {
          setError('');
          setAvailabilityConflict({ employeeName: conflict.employeeName || employees.find(item => item.id === Number(memberId))?.name || 'This employee', date: conflict.date || date });
          return;
        }
        setAvailabilityConflict(null);
        setError(conflict?.error || 'Couldn’t save this shift. Please try again.');
      },
    };
    if (shift) update.mutate({ id: shift.id, data: body }, callbacks);
    else create.mutate({ data: body }, callbacks);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); setError(''); setAvailabilityConflict(null); save(); };
  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#17212b]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <form onSubmit={submit} className="w-full max-w-lg rounded-t-3xl border border-border bg-card p-5 shadow-2xl sm:rounded-3xl sm:p-7" role="dialog" aria-modal="true" aria-labelledby="shift-dialog-title">
      <div className="flex items-start justify-between"><div><p className="eyebrow">{shift ? 'MAKE A CHANGE' : 'ADD TO THE WEEK'}</p><h2 id="shift-dialog-title" className="display-font mt-1 text-2xl font-bold">{shift ? 'Edit shift' : 'New shift'}</h2></div><button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-xl hover:bg-muted" data-testid="button-close-shift-dialog"><X size={17} /></button></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">Team member<select className="field mt-2" value={memberId} onChange={e => setMemberId(e.target.value)} required data-testid="select-shift-member"><option value="">Choose a teammate</option>{employees.filter(item => item.status === 'active').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="text-sm font-semibold sm:col-span-2">Date<input type="date" className="field mt-2" value={date} onChange={e => setDate(e.target.value)} required data-testid="input-shift-date" /></label>
        <label className="text-sm font-semibold">Starts<input type="time" className="field mt-2" value={startTime} onChange={e => setStartTime(e.target.value)} required data-testid="input-shift-start" /></label>
        <label className="text-sm font-semibold">Ends<input type="time" className="field mt-2" value={endTime} onChange={e => setEndTime(e.target.value)} required data-testid="input-shift-end" /></label>
        <label className="text-sm font-semibold sm:col-span-2">Position<input className="field mt-2" value={position} onChange={e => setPosition(e.target.value)} placeholder="e.g. Bartender" maxLength={80} required data-testid="input-shift-position" /></label>
         <label className="text-sm font-semibold sm:col-span-2">Note <span className="font-normal text-muted-foreground">(optional)</span><input className="field mt-2" value={note} onChange={e => setNote(e.target.value)} placeholder="Anything your teammate should know" maxLength={500} data-testid="input-shift-note" /></label>
         {shift && <label className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800 sm:col-span-2"><input type="checkbox" checked={openUrgent} onChange={e => setOpenUrgent(e.target.checked)} data-testid="checkbox-convert-shift-urgent" /> Mark as urgent when opening</label>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive" data-testid="text-shift-error">{error}</p>}
      {availabilityConflict && <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="alert" data-testid="warning-employee-unavailable"><p><strong>{availabilityConflict.employeeName}</strong> marked themselves unavailable on {dateLabel(availabilityConflict.date)}. Schedule anyway?</p><div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setAvailabilityConflict(null)} className="btn-secondary" data-testid="button-cancel-unavailable-override">Cancel</button><button type="button" onClick={() => { setAvailabilityConflict(null); save(true); }} disabled={pending} className="btn-primary" data-testid="button-schedule-anyway">{pending ? 'Saving…' : 'Schedule anyway'}</button></div></div>}
      <div className="mt-6 flex justify-between gap-3">
        {shift ? <div className="flex gap-1"><button type="button" onClick={() => { if (window.confirm('Make this shift available for anyone to claim?')) markOpen.mutate({ id: shift.id, data: { isUrgent: openUrgent } }, { onSuccess: () => onSaved(), onError: failure => setError((failure as { data?: { error?: string } })?.data?.error || 'Couldn’t open this shift.') }); }} className="rounded-xl px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-50" disabled={markOpen.isPending} data-testid="button-make-shift-open">{markOpen.isPending ? 'Opening…' : 'Make open'}</button><button type="button" onClick={onDelete} className="rounded-xl px-3 py-2 text-sm font-semibold text-destructive hover:bg-[#f7e9e6]" data-testid="button-delete-shift">Delete</button></div> : <span />}
        <div className="ml-auto flex gap-2"><button type="button" className="btn-secondary" onClick={onClose} data-testid="button-cancel-shift">Cancel</button><button className="btn-primary" disabled={pending} data-testid="button-save-shift">{pending ? 'Saving…' : shift ? 'Save changes' : 'Add shift'}</button></div>
      </div>
    </form>
  </div>;
}

function OpenShiftEditor({ initialDate, onClose, onSaved }: { initialDate: string; onClose: () => void; onSaved: () => void }) {
  const create = useCreateOpenShift();
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('02:00');
  const [position, setPosition] = useState('');
  const [note, setNote] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [error, setError] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!position.trim() || startTime === endTime) { setError('Add a role and a shift with a non-zero duration.'); return; }
    create.mutate({ data: { date, startTime, endTime, position: position.trim(), note: note.trim() || undefined, isUrgent } }, {
      onSuccess: onSaved,
      onError: failure => setError((failure as { data?: { error?: string } })?.data?.error || 'Couldn’t post the open shift.'),
    });
  };
  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#17212b]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form onSubmit={submit} className="w-full max-w-lg rounded-t-3xl border border-border bg-card p-5 shadow-2xl sm:rounded-3xl sm:p-7" role="dialog" aria-modal="true" aria-labelledby="open-shift-title">
      <div className="flex items-start justify-between"><div><p className="eyebrow">COVER THE GAP</p><h2 id="open-shift-title" className="display-font mt-1 text-2xl font-bold">Post open shift</h2></div><button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-xl hover:bg-muted" data-testid="button-close-open-shift"><X size={17} /></button></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">Date<input type="date" className="field mt-2" value={date} onChange={event => setDate(event.target.value)} required data-testid="input-open-shift-date" /></label>
        <label className="text-sm font-semibold">Starts<input type="time" className="field mt-2" value={startTime} onChange={event => setStartTime(event.target.value)} required data-testid="input-open-shift-start" /></label>
        <label className="text-sm font-semibold">Ends<input type="time" className="field mt-2" value={endTime} onChange={event => setEndTime(event.target.value)} required data-testid="input-open-shift-end" /></label>
        <label className="text-sm font-semibold sm:col-span-2">Role / position<input className="field mt-2" value={position} onChange={event => setPosition(event.target.value)} placeholder="e.g. Bartender" maxLength={80} required data-testid="input-open-shift-position" /></label>
        <label className="text-sm font-semibold sm:col-span-2">Note <span className="font-normal text-muted-foreground">(optional)</span><input className="field mt-2" value={note} onChange={event => setNote(event.target.value)} maxLength={500} data-testid="input-open-shift-note" /></label>
        <label className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800 sm:col-span-2"><input type="checkbox" checked={isUrgent} onChange={event => setIsUrgent(event.target.checked)} data-testid="checkbox-open-shift-urgent" /> Urgent — highlight this opening to the team</label>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <div className="mt-6 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose} data-testid="button-cancel-open-shift">Cancel</button><button className="btn-primary" disabled={create.isPending} data-testid="button-submit-open-shift">{create.isPending ? 'Posting…' : 'Post open shift'}</button></div>
    </form>
  </div>;
}

function SchedulePage() {
  const [weekStart, setWeekStart] = useState(dateKey(mondayOf()));
  const [editor, setEditor] = useState<{ shift?: Shift; date?: string } | null>(null);
  const [openEditor, setOpenEditor] = useState(false);
  const [exporting, setExporting] = useState(false);
  const client = useQueryClient();
  const params = { weekStart };
  const schedule = useGetSchedule(params, { query: { queryKey: getGetScheduleQueryKey(params), refetchInterval: 15000 } });
  const team = useListTeam();
  const publish = usePublishSchedule();
  const [notice, setNotice] = useState('');
  const removeShift = useDeleteShift();
  const shifts = schedule.data?.shifts ?? [];
  const openShifts = shifts.filter(shift => shift.isOpen && shift.memberId === null);
  const employees = schedule.data?.employees ?? team.data ?? [];
  const days = daysFrom(new Date(`${weekStart}T12:00:00`));
  const hoursByMember = new Map<number, number>();
  for (const shift of shifts) {
    if (shift.memberId === null || shift.isOpen) continue;
    hoursByMember.set(shift.memberId, (hoursByMember.get(shift.memberId) ?? 0) + shiftDurationHours(shift.startTime, shift.endTime));
  }
  const invalidate = () => {
    client.invalidateQueries({ queryKey: getGetScheduleQueryKey() });
    client.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
    client.invalidateQueries({ queryKey: getListMyShiftsQueryKey() });
  };
  const exportTimesheet = async () => {
    setExporting(true);
    setNotice('');
    try {
      const csv = await exportTimesheetCsv({ weekStart }, { responseType: 'text' });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `remise-timesheet-${weekStart}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setNotice('Timesheet CSV downloaded.');
    } catch (error) {
      const errorData = (error as { data?: { error?: string } })?.data;
      setNotice(errorData?.error || (error instanceof Error ? error.message : 'Couldn’t export this timesheet.'));
    } finally {
      setExporting(false);
    }
  };
  const deleteFromEditor = (shift: Shift) => {
    if (!window.confirm('Delete this shift? This can’t be undone.')) return;
    removeShift.mutate({ id: shift.id }, { onSuccess: () => { invalidate(); setEditor(null); }, onError: () => setNotice('Couldn’t delete that shift.') });
  };
  if (schedule.isLoading || team.isLoading) return <LoadingBlock label="Loading the schedule" />;
  if (schedule.isError || team.isError) return <ErrorState onRetry={() => { schedule.refetch(); team.refetch(); }} />;
  return <div className="animate-rise">
    <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
      <div><p className="eyebrow">MANAGER / SCHEDULE</p><h1 className="display-font mt-2 text-4xl font-extrabold">The week, in view.</h1><p className="mt-2 text-sm text-muted-foreground">Build a plan that works for the people who make the place.</p></div>
      <div className="flex flex-wrap items-center gap-2"><WeekSelector weekStart={weekStart} setWeekStart={setWeekStart} />
        <button className="btn-secondary" disabled={exporting} onClick={exportTimesheet} data-testid="button-export-timesheet">{exporting ? 'Exporting…' : <><Download size={15} /> Export timesheet (CSV)</>}</button>
        <button className="btn-primary" disabled={publish.isPending || shifts.length === 0 || schedule.data?.published} onClick={() => publish.mutate({ data: { weekStart } }, { onSuccess: () => { invalidate(); setNotice('The week is published.'); }, onError: () => setNotice('Couldn’t publish the schedule.') })} data-testid="button-publish-schedule">{schedule.data?.published ? <><Check size={16} /> Published</> : publish.isPending ? 'Publishing…' : <><Send size={15} /> Publish week</>}</button>
      </div>
    </div>
    {publish.isError && <p className="mt-3 text-sm text-destructive" role="alert">Couldn’t publish the week. Please try again.</p>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <div className="flex items-center gap-2 text-sm"><span className={`h-2.5 w-2.5 rounded-full ${schedule.data?.published ? 'bg-[#7ca668]' : 'bg-[#d1ae54]'}`} /><span className="font-semibold">{schedule.data?.published ? 'Published for your team' : 'Draft schedule'}</span><span className="hidden text-muted-foreground sm:inline">· {shifts.length} shifts · {employees.filter(member => member.status === 'active').length} team members</span></div>
       <div className="flex gap-2"><button onClick={() => setOpenEditor(true)} className="btn-secondary py-2" data-testid="button-post-open-shift"><Plus size={15} /> Post open shift</button><button onClick={() => setEditor({ date: weekStart })} disabled={!employees.some(member => member.status === 'active')} className="btn-secondary py-2" data-testid="button-add-shift"><Plus size={15} /> Add shift</button></div>
    </div>
    {!shifts.length ? <div className="surface mt-5 flex min-h-[360px] flex-col items-center justify-center px-6 py-12 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-[20px] bg-[#edf1e2] text-[#617843]"><CalendarDays size={27} /></div>
      <p className="eyebrow mt-6">A FRESH WEEK</p><h2 className="display-font mt-2 text-2xl font-bold">No shifts yet. Enjoy the peace while it lasts.</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">When you’re ready, add the first shift and give your team a clear plan.</p>
      <button onClick={() => setEditor({ date: weekStart })} className="btn-primary mt-5" disabled={!employees.some(member => member.status === 'active')} data-testid="button-add-first-shift"><Plus size={16} /> Add the first shift</button>
      {!employees.some(member => member.status === 'active') && <Link href="/team" className="mt-3 text-sm font-semibold underline underline-offset-4" data-testid="link-add-team-first">Invite a teammate first</Link>}
    </div> : <div className="surface mt-5 overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[940px]">
          <div className="grid grid-cols-[180px_repeat(7,minmax(108px,1fr))] border-b border-border bg-[#f4f1e9]">
            <div className="p-4 text-[10px] font-bold uppercase tracking-[.14em] text-muted-foreground">TEAM</div>
            {days.map(day => <div key={dateKey(day)} className="border-l border-border px-2 py-3 text-center"><p className="text-[10px] font-bold uppercase text-muted-foreground">{dateLabel(day, { weekday: 'short' })}</p><p className="mt-1 font-semibold">{dateLabel(day, { day: 'numeric', month: 'short' })}</p></div>)}
          </div>
          {employees.filter(member => member.status === 'active').map(member => <div className="grid min-h-[110px] grid-cols-[180px_repeat(7,minmax(108px,1fr))] border-b border-border last:border-b-0" key={member.id} data-testid={`row-schedule-member-${member.id}`}>
            <div className="flex items-start gap-2.5 p-4"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e7edda] text-[10px] font-bold text-[#526439]">{initials(member.name)}</span><span className="min-w-0"><span className="block truncate text-sm font-semibold">{member.name}</span><span className="mt-1 block truncate text-[11px] text-muted-foreground">{member.email}</span>{(() => { const hours = hoursByMember.get(member.id) ?? 0; const overtime = Math.max(hours - 40, 0); const tone = hours > 40 ? 'text-red-700' : hours >= 36 ? 'text-amber-700' : 'text-muted-foreground'; return <><span className={`mt-1 block text-[11px] font-semibold ${tone}`} data-testid={`text-weekly-hours-${member.id}`}>{hoursLabel(hours)} hrs this week</span>{overtime > 0 && <span className="block text-[10px] font-semibold text-red-700" data-testid={`text-overtime-warning-${member.id}`}>{member.name} is at {hoursLabel(hours)} hrs, {hoursLabel(overtime)} hrs of overtime</span>}</>; })()}</span></div>
            {days.map(day => {
              const dayStr = dateKey(day);
              const onDay = shifts.filter(shift => shift.memberId === member.id && shift.date.slice(0, 10) === dayStr);
              return <div key={dayStr} className="group border-l border-border p-1.5">
                 <div className="space-y-1">{onDay.map(shift => <button key={shift.id} onClick={() => setEditor({ shift })} className={`w-full rounded-lg px-2 py-2 text-left transition ${shift.availabilityConflict ? 'border border-amber-300 bg-amber-50 hover:bg-amber-100' : 'bg-[#edf1e2] hover:bg-[#e4ebd3]'}`} data-testid={`button-edit-shift-${shift.id}`}><span className="flex items-center justify-between gap-1"><span className="block truncate text-[11px] font-bold text-[#4f6334]">{shift.position}</span>{shift.availabilityConflict && <AlertTriangle size={13} className="shrink-0 text-amber-700" aria-label="Employee unavailable this day" />}</span><span className="mt-1 block text-[10px] text-[#65764d]">{shiftTimeLabel(shift.startTime, shift.endTime)}</span>{shift.claimedAt && <span className="mt-1 block truncate text-[9px] font-semibold text-emerald-800">Claimed by {shift.memberName} at {new Date(shift.claimedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}</button>)}</div>
                <button onClick={() => setEditor({ date: dayStr })} aria-label={`Add shift for ${member.name} on ${dateLabel(dayStr)}`} className="mt-1 flex min-h-7 w-full items-center justify-center rounded-lg text-muted-foreground/0 transition hover:bg-muted hover:text-muted-foreground group-hover:text-muted-foreground" data-testid={`button-add-shift-${member.id}-${dayStr}`}><Plus size={14} /></button>
              </div>;
            })}
          </div>)}
          <div className="grid min-h-[90px] grid-cols-[180px_repeat(7,minmax(108px,1fr))] border-b border-border bg-red-50/30" data-testid="row-open-shifts"><div className="p-4"><span className="text-sm font-bold text-red-800">Open shifts</span><span className="mt-1 block text-[11px] text-muted-foreground">{openShifts.length} unfilled</span></div>{days.map(day => { const dayStr = dateKey(day); return <div key={dayStr} className="border-l border-border p-1.5"><div className="space-y-1">{openShifts.filter(shift => shift.date.slice(0, 10) === dayStr).map(shift => <div key={shift.id} className="rounded-lg border border-red-200 bg-white px-2 py-2 text-left" data-testid={`card-manager-open-shift-${shift.id}`}><div className="flex items-center justify-between gap-1"><span className="truncate text-[11px] font-bold">{shift.position}</span>{shift.isUrgent && <span className="rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-red-700">Urgent</span>}</div><span className="mt-1 block text-[10px] text-muted-foreground">{shiftTimeLabel(shift.startTime, shift.endTime)}</span></div>)}</div></div>; })}</div>
        </div>
      </div>
      {!employees.some(member => member.status === 'active') && <div className="p-8 text-center text-sm text-muted-foreground">Invite a teammate to start building the week.</div>}
    </div>}
    {editor && <ShiftEditor shift={editor.shift} initialDate={editor.date} employees={employees} onClose={() => setEditor(null)} onSaved={warning => { setEditor(null); invalidate(); if (warning) setNotice(warning); }} onDelete={editor.shift ? () => deleteFromEditor(editor.shift!) : undefined} />}
    {openEditor && <OpenShiftEditor initialDate={weekStart} onClose={() => setOpenEditor(false)} onSaved={() => { setOpenEditor(false); invalidate(); }} />}
    {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
  </div>;
}

function TeamPage() {
  const team = useListTeam();
  const invite = useCreateTeamInvite();
  const updateJobTitle = useUpdateTeamMemberTitle();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [jobTitle, setJobTitle] = useState<'Barback' | 'Bartender'>('Bartender');
  const [jobTitleError, setJobTitleError] = useState('');
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const client = useQueryClient();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    invite.mutate({ data: { name: name.trim(), email: email.trim(), jobTitle } }, {
      onSuccess: result => {
        const url = `${window.location.origin}${basePath}/invites/accept?code=${encodeURIComponent(result.inviteCode)}`;
        setLink(url); setName(''); setEmail(''); setJobTitle('Bartender');
        client.invalidateQueries({ queryKey: getListTeamQueryKey() });
      },
    });
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2200); }
    catch { setCopied(false); }
  };
  if (team.isLoading) return <LoadingBlock label="Loading your team" />;
  if (team.isError) return <ErrorState onRetry={() => team.refetch()} />;
  const members = team.data ?? [];
  return <div className="animate-rise">
     <div><p className="eyebrow">MANAGER / TEAM</p><h1 className="display-font mt-2 text-4xl font-extrabold">Good people, one place.</h1><p className="mt-2 text-sm text-muted-foreground">Assign Barback or Bartender job titles; manager access stays separate.</p></div>
    <div className="mt-7 grid gap-5 xl:grid-cols-[1.4fr_.7fr]">
      <section className="surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4"><div><h2 className="font-semibold">Your team</h2><p className="mt-1 text-xs text-muted-foreground">{members.filter(m => m.status === 'active').length} active · {members.filter(m => m.status === 'invited').length} invited</p></div><Users size={19} className="text-muted-foreground" /></div>
        {members.length ? <div className="divide-y divide-border">{members.map(person => <div key={person.id} className="flex items-center justify-between gap-3 px-5 py-4" data-testid={`row-team-member-${person.id}`}>
          <div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e7edda] text-xs font-bold text-[#526439]">{initials(person.name || person.email)}</span><div className="min-w-0"><p className="truncate text-sm font-semibold">{person.name}</p><p className="mt-1 truncate text-xs text-muted-foreground">{person.email}</p></div></div>
          <div className="flex shrink-0 items-center gap-2">{person.role === 'manager' ? <span className="text-xs text-muted-foreground">Management</span> : <><select aria-label={`Job title for ${person.name}`} className="max-w-28 rounded-lg border border-border bg-card px-2 py-1.5 text-xs" value={person.jobTitle === 'Barback' || person.jobTitle === 'Bartender' ? person.jobTitle : ''} disabled={person.status !== 'active' || updateJobTitle.isPending} onChange={e => { setJobTitleError(''); updateJobTitle.mutate({ id: person.id, data: { jobTitle: e.target.value as 'Barback' | 'Bartender' } }, { onSuccess: () => client.invalidateQueries({ queryKey: getListTeamQueryKey() }), onError: () => setJobTitleError('Couldn’t update that job title.') }); }} data-testid={`select-job-title-${person.id}`}><option value="" disabled>Set title</option><option value="Barback">Barback</option><option value="Bartender">Bartender</option></select><HourlyRateEditor member={person} /></>}<StatusPill status={person.status} /></div>
        </div>)}</div> : <div className="px-6 py-14 text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#edf1e2] text-[#617843]"><Users size={23} /></div><h3 className="mt-4 font-semibold">The roster is yours to start.</h3><p className="mt-1 text-sm text-muted-foreground">Invite the first teammate when you’re ready.</p></div>}
        {jobTitleError && <p className="px-5 pb-4 text-sm text-destructive" role="alert">{jobTitleError}</p>}
      </section>
      <section className="surface h-fit p-5 md:p-6">
         <p className="eyebrow">BRING SOMEONE IN</p><h2 className="display-font mt-2 text-2xl font-bold">Invite a teammate.</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Choose a job title. Manager access stays separate.</p>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <label className="block text-sm font-semibold">Name<input className="field mt-1.5" value={name} onChange={e => setName(e.target.value)} placeholder="Their name" maxLength={120} required data-testid="input-invite-name" /></label>
          <label className="block text-sm font-semibold">Email<input type="email" className="field mt-1.5" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required data-testid="input-invite-email" /></label>
          <label className="block text-sm font-semibold">Job title<select className="field mt-1.5" value={jobTitle} onChange={e => setJobTitle(e.target.value as typeof jobTitle)} data-testid="select-invite-job-title"><option value="Barback">Barback</option><option value="Bartender">Bartender</option></select></label>
          <button className="btn-primary w-full" disabled={invite.isPending} data-testid="button-send-invite">{invite.isPending ? 'Preparing invite…' : 'Create invite link'} <ArrowRight size={16} /></button>
        </form>
        {invite.isError && <p className="mt-3 text-sm text-destructive" role="alert">Couldn’t create the invite. Please try again.</p>}
        {link && <div className="mt-4 rounded-xl border border-[#dce5c5] bg-[#eff3e5] p-4" data-testid="invite-link-result"><p className="text-sm font-semibold text-[#465833]">Ready to share</p><p className="mt-1 break-all text-xs text-[#65764d]">{link}</p><button className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-[#465833]" onClick={copyLink} data-testid="button-copy-invite">{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy link'}</button></div>}
        <div className="mt-5 flex gap-2 border-t border-border pt-4 text-xs leading-5 text-muted-foreground"><Settings2 size={15} className="mt-0.5 shrink-0" />Invites use a shareable code. There’s no email delivery step.</div>
      </section>
    </div>
  </div>;
}

function RequestsPage() {
  const { data: user } = useGetCurrentUser();
  const requestsQuery = useListRequests();
  const fromDate = dateKey(new Date());
  const shiftsQuery = useListMyShifts({ fromDate }, { query: { queryKey: getListMyShiftsQueryKey({ fromDate }), enabled: user?.role === 'employee' } });
  const swapShiftsQuery = useListTradeEligibleShifts({ query: { queryKey: getListTradeEligibleShiftsQueryKey(), enabled: user?.role === 'employee' } });
  const teammatesQuery = useListTeam({ query: { queryKey: getListTeamQueryKey(), enabled: user?.role === 'employee' } });
  const timeOff = useCreateTimeOffRequest();
  const trade = useCreateTradeRequest();
  const claimTrade = useClaimTrade();
  const decide = useDecideRequest();
  const client = useQueryClient();
  const [timeOffOpen, setTimeOffOpen] = useState(false);
  const [tradeShift, setTradeShift] = useState<Shift | null>(null);
  const [tradeMode, setTradeMode] = useState<'swap' | 'handoff' | 'open_pickup'>('open_pickup');
  const [counterShiftId, setCounterShiftId] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [tradeReason, setTradeReason] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState('');
  const manager = user?.role === 'manager';
  const requests = requestsQuery.data ?? [];
  const mine = requests;
  const invalidate = () => {
    client.invalidateQueries({ queryKey: getListRequestsQueryKey() });
    client.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
    client.invalidateQueries({ queryKey: getListMyShiftsQueryKey() });
    client.invalidateQueries({ queryKey: getGetScheduleQueryKey() });
  };
  const submitTimeOff = (e: FormEvent) => {
    e.preventDefault();
    timeOff.mutate({ data: { startDate, endDate, reason: reason.trim() } }, { onSuccess: () => { invalidate(); setTimeOffOpen(false); setStartDate(''); setEndDate(''); setReason(''); }, onError: () => setNotice('Couldn’t send the request.') });
  };
  const submitTrade = () => {
    if (!tradeShift) return;
    trade.mutate({ data: {
      shiftId: tradeShift.id,
      mode: tradeMode,
      ...(tradeMode === 'swap' ? { counterShiftId: Number(counterShiftId) } : {}),
      ...(tradeMode === 'handoff' ? { recipientId: Number(recipientId) } : {}),
      ...(tradeReason.trim() ? { reason: tradeReason.trim() } : {}),
    } }, { onSuccess: () => { invalidate(); setTradeShift(null); setTradeReason(''); setNotice('Your request is waiting for manager approval.'); }, onError: () => setNotice('Couldn’t send that shift request.') });
  };
  if (requestsQuery.isLoading || (!manager && shiftsQuery.isLoading)) return <LoadingBlock label="Loading requests" />;
  if (requestsQuery.isError || (!manager && shiftsQuery.isError)) return <ErrorState onRetry={() => { requestsQuery.refetch(); shiftsQuery.refetch(); }} />;
  const pending = mine.filter(item => item.status === 'pending');
  return <div className="animate-rise">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="eyebrow">{manager ? 'MANAGER / INBOX' : 'MY WORK / REQUESTS'}</p><h1 className="display-font mt-2 text-4xl font-extrabold">{manager ? 'A small thing to review.' : 'Requests, in good order.'}</h1><p className="mt-2 text-sm text-muted-foreground">{manager ? 'Keep the week moving with a quick reply.' : 'Ask for a day off or offer a shift to a teammate.'}</p></div>{!manager && <button className="btn-primary self-start" onClick={() => setTimeOffOpen(true)} data-testid="button-request-time-off"><Plus size={16} /> Request time off</button>}</div>
    <div className="mt-7 flex items-center gap-4 rounded-2xl bg-[#293744] p-5 text-[#f7f5ef]"><div className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-[#d7e7a7]"><FileClock size={20} /></div><div><p className="font-semibold">{pending.length ? `${pending.length} waiting for a decision` : 'You’re all caught up.'}</p><p className="mt-1 text-sm text-white/60">{manager ? 'Pending requests from your team.' : 'New requests and updates will appear here.'}</p></div></div>
    {!manager && <section className="mt-7">
       <div className="mb-3 flex items-end justify-between"><div><p className="eyebrow">SHIFT CHANGES</p><h2 className="display-font mt-1 text-xl font-bold">Need to change a shift?</h2></div><span className="text-xs text-muted-foreground">Your upcoming published shifts</span></div>
       {shiftsQuery.data?.length ? <div className="surface divide-y divide-border px-5">{shiftsQuery.data.map(shift => <ShiftRow key={shift.id} shift={shift} right={<button onClick={() => { setTradeShift(shift); setTradeMode('open_pickup'); setCounterShiftId(''); setRecipientId(''); setTradeReason(''); }} disabled={trade.isPending} className="btn-secondary px-3 py-2 text-xs" data-testid={`button-offer-shift-${shift.id}`}>Change shift <ArrowUpRight size={14} /></button>} />)}</div> : <div className="surface p-5 text-sm text-muted-foreground">No upcoming shifts to offer right now.</div>}
    </section>}
    <section className="mt-7">
      <div className="mb-3 flex items-end justify-between"><div><p className="eyebrow">{manager ? 'TEAM INBOX' : 'REQUEST HISTORY'}</p><h2 className="display-font mt-1 text-xl font-bold">{manager ? 'Requests to review' : 'Your requests'}</h2></div><span className="text-xs text-muted-foreground">{mine.length} total</span></div>
      {!mine.length ? <div className="surface flex flex-col items-center px-6 py-12 text-center"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#edf1e2] text-[#617843]"><CheckCircle2 size={22} /></div><p className="mt-4 font-semibold">{manager ? 'Nothing waiting in the inbox.' : 'Nothing to catch up on.'}</p><p className="mt-1 text-sm text-muted-foreground">{manager ? 'The team is all clear for now.' : 'Your time-off and shift requests will live here.'}</p></div> : <div className="space-y-3">
         {mine.map(item => <RequestCard key={item.id} request={item} manager={!!manager} canClaim={item.requesterName !== user?.name} onDecide={(status) => decide.mutate({ id: item.id, data: { status } }, { onSuccess: (result) => { invalidate(); setNotice(status === 'approved' && result.overlapShifts.length ? `Approved. ${result.overlapShifts.length} scheduled shift${result.overlapShifts.length === 1 ? '' : 's'} still overlap; none were removed.` : status === 'approved' ? 'Request approved.' : 'Request declined.'); }, onError: () => setNotice('Couldn’t update that request.') })} onClaim={() => claimTrade.mutate({ id: item.id }, { onSuccess: () => { invalidate(); setNotice('You’re in line for this shift.'); }, onError: () => setNotice('Couldn’t claim that shift.') })} busy={decide.isPending || claimTrade.isPending} />)}
      </div>}
    </section>
    {tradeShift && <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#17212b]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) setTradeShift(null); }}>
      <div className="w-full max-w-md rounded-t-3xl border border-border bg-card p-6 shadow-2xl sm:rounded-3xl" role="dialog" aria-modal="true" aria-labelledby="shift-change-title">
        <div className="flex justify-between"><div><p className="eyebrow">SHIFT CHANGE</p><h2 id="shift-change-title" className="display-font mt-1 text-2xl font-bold">Find coverage</h2><p className="mt-2 text-sm text-muted-foreground">{tradeShift.position} · {dateLabel(tradeShift.date, { weekday: 'long', month: 'short', day: 'numeric' })} · {shiftTimeLabel(tradeShift.startTime, tradeShift.endTime)}</p></div><button type="button" onClick={() => setTradeShift(null)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-xl hover:bg-muted"><X size={17} /></button></div>
        <label className="mt-5 block text-sm font-semibold">Request type<select className="field mt-2" value={tradeMode} onChange={e => setTradeMode(e.target.value as typeof tradeMode)}><option value="open_pickup">Available for pickup — anyone can claim</option><option value="handoff">Hand off to a teammate</option><option value="swap">Swap shifts with a teammate</option></select></label>
        {tradeMode === 'swap' && <label className="mt-4 block text-sm font-semibold">Teammate shift<select className="field mt-2" value={counterShiftId} onChange={e => setCounterShiftId(e.target.value)}><option value="">Choose a shift to swap</option>{(swapShiftsQuery.data ?? []).map(item => <option key={item.id} value={item.id}>{item.memberName} · {dateLabel(item.date, { month: 'short', day: 'numeric' })} · {item.position} · {shiftTimeLabel(item.startTime, item.endTime)}</option>)}</select></label>}
        {tradeMode === 'handoff' && <label className="mt-4 block text-sm font-semibold">Hand off to<select className="field mt-2" value={recipientId} onChange={e => setRecipientId(e.target.value)}><option value="">Choose a teammate</option>{(teammatesQuery.data ?? []).filter(item => item.email !== user?.email && item.role === 'employee' && item.status === 'active').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        <label className="mt-4 block text-sm font-semibold">Note for your manager <span className="font-normal text-muted-foreground">(optional)</span><textarea className="field mt-2 min-h-20 resize-y" value={tradeReason} onChange={e => setTradeReason(e.target.value)} maxLength={500} placeholder="Add a reason or helpful context" data-testid="input-shift-request-reason" /></label>
        <p className="mt-4 rounded-xl bg-[#f7f5ee] p-3 text-xs leading-5 text-muted-foreground">Nothing changes until your manager approves. You remain assigned while coverage is pending. If you’re sick or have an emergency, contact your manager—don’t come in sick.</p>
        {trade.isError && <p className="mt-3 text-sm text-destructive" role="alert">Couldn’t send that shift request.</p>}
        <div className="mt-5 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setTradeShift(null)}>Cancel</button><button className="btn-primary" disabled={trade.isPending || (tradeMode === 'swap' && !counterShiftId) || (tradeMode === 'handoff' && !recipientId)} onClick={submitTrade}>{trade.isPending ? 'Sending…' : 'Send request'}</button></div>
      </div>
    </div>}
    {timeOffOpen && <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#17212b]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) setTimeOffOpen(false); }}>
      <form onSubmit={submitTimeOff} className="w-full max-w-md rounded-t-3xl border border-border bg-card p-6 shadow-2xl sm:rounded-3xl" role="dialog" aria-modal="true" aria-labelledby="time-off-title">
        <div className="flex justify-between"><div><p className="eyebrow">A LITTLE TIME AWAY</p><h2 id="time-off-title" className="display-font mt-1 text-2xl font-bold">Request time off</h2></div><button type="button" onClick={() => setTimeOffOpen(false)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-xl hover:bg-muted" data-testid="button-close-time-off"><X size={17} /></button></div>
        <div className="mt-5 grid grid-cols-2 gap-3"><label className="text-sm font-semibold">From<input type="date" className="field mt-1.5" required value={startDate} onChange={e => setStartDate(e.target.value)} data-testid="input-time-off-start" /></label><label className="text-sm font-semibold">Through<input type="date" className="field mt-1.5" required min={startDate} value={endDate} onChange={e => setEndDate(e.target.value)} data-testid="input-time-off-end" /></label></div>
        <label className="mt-4 block text-sm font-semibold">A note for your manager<textarea className="field mt-1.5 min-h-24 resize-y" value={reason} onChange={e => setReason(e.target.value)} maxLength={500} required placeholder="Share a little context" data-testid="input-time-off-reason" /></label>
        {timeOff.isError && <p className="mt-3 text-sm text-destructive" role="alert">Couldn’t send your request.</p>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setTimeOffOpen(false)} data-testid="button-cancel-time-off">Cancel</button><button className="btn-primary" disabled={timeOff.isPending} data-testid="button-submit-time-off">{timeOff.isPending ? 'Sending…' : 'Send request'} <ArrowRight size={15} /></button></div>
      </form>
    </div>}
    {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
  </div>;
}

function RequestCard({ request, manager, canClaim, onDecide, onClaim, busy }: { request: ScheduleRequest; manager: boolean; canClaim: boolean; onDecide: (status: 'approved' | 'denied') => void; onClaim: () => void; busy: boolean }) {
  const trade = request.type === 'trade';
  const tradeMode = request.tradeMode ?? 'open_pickup';
  const start = request.shiftDate || request.startDate;
  return <article className="surface p-4 md:p-5" data-testid={`card-request-${request.id}`}>
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
      <div className="flex gap-3"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${trade ? 'bg-[#f4eadf] text-[#8b6441]' : 'bg-[#e7edef] text-[#4e6b73]'}`}>{trade ? <ArrowDownLeft size={18} /> : <CalendarDays size={18} />}</span>
        <div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{trade ? tradeMode === 'swap' ? 'Shift swap' : tradeMode === 'handoff' ? 'Direct handoff' : 'Available for pickup' : 'Time off'}</h3><StatusPill status={request.status} /></div>
          <p className="mt-1 text-sm text-muted-foreground">{manager || trade ? `${request.requesterName} · ` : ''}{dateLabel(start, { month: 'long', day: 'numeric' })}{!trade && request.endDate !== request.startDate ? ` – ${dateLabel(request.endDate, { month: 'short', day: 'numeric' })}` : ''}</p>
           {trade && tradeMode === 'swap' && <div className="mt-2 space-y-1 rounded-xl bg-[#f7f5ee] p-3 text-xs text-muted-foreground"><p><strong className="text-foreground">{request.requesterName}</strong> · {request.shiftPosition} · {request.shiftDate && dateLabel(request.shiftDate, { month: 'short', day: 'numeric' })} · {request.shiftStartTime && shiftTimeLabel(request.shiftStartTime, request.shiftEndTime || request.shiftStartTime)}</p><p><strong className="text-foreground">{request.counterMemberName}</strong> · {request.counterShiftPosition} · {request.counterShiftDate && dateLabel(request.counterShiftDate, { month: 'short', day: 'numeric' })} · {request.counterShiftStartTime && shiftTimeLabel(request.counterShiftStartTime, request.counterShiftEndTime || request.counterShiftStartTime)}</p></div>}
           {trade && tradeMode === 'handoff' && <p className="mt-1 text-xs text-muted-foreground">{request.requesterName} → {request.recipientName || 'teammate'} · {request.shiftPosition || 'Shift'}{request.shiftStartTime ? ` · ${shiftTimeLabel(request.shiftStartTime, request.shiftEndTime || request.shiftStartTime)}` : ''}</p>}
           {trade && tradeMode === 'open_pickup' && <p className="mt-1 text-xs text-muted-foreground">{request.shiftPosition || 'Shift'}{request.shiftStartTime ? ` · ${shiftTimeLabel(request.shiftStartTime, request.shiftEndTime || request.shiftStartTime)}` : ''}{request.claimantName ? ` · pickup claimed by ${request.claimantName}` : ' · waiting for a teammate to claim'}</p>}
           {request.reason && <p className="mt-2 max-w-2xl text-sm leading-6">{request.reason}</p>}
            {manager && !trade && request.status === 'pending' && request.overlapShifts.length > 0 && <div className="mt-3 rounded-xl border border-[#e5c98d] bg-[#faf3df] p-3 text-xs leading-5 text-[#69531f]" role="alert" data-testid={`warning-request-overlap-${request.id}`}><p className="font-bold">{request.overlapShifts.length} scheduled shift{request.overlapShifts.length === 1 ? '' : 's'} overlap this time off request.</p><p className="mt-0.5">Approving will not remove these shifts; please review coverage.</p>{request.overlapShifts.map(shift => <p key={shift.id} className="mt-1">{dateLabel(shift.date, { weekday: 'short', month: 'short', day: 'numeric' })} · {shiftTimeLabel(shift.startTime, shift.endTime)} · {shift.position}</p>)}</div>}
          <p className="mt-2 text-[11px] text-muted-foreground">Sent {dateLabel(request.createdAt, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
        </div>
      </div>
      {manager && request.status === 'pending' ? <div className="flex shrink-0 gap-2 sm:pt-1">
        <button onClick={() => onDecide('denied')} disabled={busy} className="btn-secondary px-3 py-2 text-xs text-destructive" data-testid={`button-deny-request-${request.id}`}><XCircle size={14} /> Decline</button>
        <button onClick={() => onDecide('approved')} disabled={busy || (trade && tradeMode === 'open_pickup' && !request.claimantId)} title={trade && tradeMode === 'open_pickup' && !request.claimantId ? 'A teammate must claim this shift first.' : undefined} className="btn-primary px-3 py-2 text-xs" data-testid={`button-approve-request-${request.id}`}><Check size={14} /> Approve</button>
      </div> : !manager && canClaim && trade && tradeMode === 'open_pickup' && request.status === 'pending' && !request.claimantId ? <button onClick={onClaim} disabled={busy} className="btn-secondary self-start px-3 py-2 text-xs sm:mt-1" data-testid={`button-claim-request-${request.id}`}>Slot me in, Coach <ArrowRight size={14} /></button> : null}
    </div>
  </article>;
}

function AvailabilityPage() {
  const [weekStart, setWeekStart] = useState(dateKey(mondayOf()));
  const params = { weekStart };
  const availabilityQuery = useGetAvailability(params, { query: { queryKey: getGetAvailabilityQueryKey(params) } });
  const updateAvailability = useUpdateAvailability();
  const client = useQueryClient();
  const [days, setDays] = useState<Record<string, Availability['status'] | ''>>({});
  const [notice, setNotice] = useState('');
  const source = useMemo(() => availabilityQuery.data ?? [], [availabilityQuery.data]);
  useEffect(() => {
    const initialized: Record<string, Availability['status'] | ''> = {};
    source.forEach(item => { initialized[item.date.slice(0, 10)] = item.status; });
    setDays(initialized);
  }, [source]);
  const weekDays = daysFrom(new Date(`${weekStart}T12:00:00`));
  const ready = weekDays.every(day => days[dateKey(day)] === 'available' || days[dateKey(day)] === 'unavailable');
  const save = () => {
    if (!ready) return;
    updateAvailability.mutate({ data: { weekStart, days: weekDays.map(day => ({ date: dateKey(day), status: days[dateKey(day)] as 'available' | 'unavailable' })) } }, {
      onSuccess: () => { client.invalidateQueries({ queryKey: getGetAvailabilityQueryKey() }); setNotice('Availability saved.'); },
      onError: () => setNotice('Couldn’t save your availability.'),
    });
  };
  if (availabilityQuery.isLoading) return <LoadingBlock label="Loading availability" />;
  if (availabilityQuery.isError) return <ErrorState onRetry={() => availabilityQuery.refetch()} />;
  return <div className="animate-rise max-w-4xl">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="eyebrow">MY WORK / AVAILABILITY</p><h1 className="display-font mt-2 text-4xl font-extrabold">When can you work?</h1><p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Mark the days you’re available or unavailable. Your manager can plan around your week.</p></div><WeekSelector weekStart={weekStart} setWeekStart={setWeekStart} /></div>
    <div className="surface mt-7 overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-5 py-4"><div><p className="text-sm font-semibold">Availability for this week</p><p className="mt-1 text-xs text-muted-foreground">{weekRange(weekStart)}</p></div><Clock3 size={19} className="text-muted-foreground" /></div>
      <div className="divide-y divide-border">{weekDays.map(day => {
        const key = dateKey(day);
        const current = days[key] ?? '';
        return <div key={key} className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center" data-testid={`row-availability-${key}`}>
          <div><p className="font-semibold">{dateLabel(day, { weekday: 'long' })}</p><p className="mt-1 text-xs text-muted-foreground">{dateLabel(day, { month: 'long', day: 'numeric' })}</p></div>
          <div className="flex rounded-xl border border-border bg-background p-1">
            {(['available', 'unavailable'] as const).map(status => <button key={status} onClick={() => setDays(previous => ({ ...previous, [key]: status }))} className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize transition ${current === status ? status === 'available' ? 'bg-[#e6efe7] text-[#3e7658]' : 'bg-[#f3e8e4] text-[#a34238]' : 'text-muted-foreground hover:bg-muted'}`} aria-pressed={current === status} data-testid={`button-${status}-${key}`}>{status}</button>)}
          </div>
        </div>;
      })}</div>
      <div className="flex flex-col justify-between gap-3 border-t border-border bg-[#f7f5ee] px-5 py-4 sm:flex-row sm:items-center"><p className="text-xs text-muted-foreground">{ready ? 'Your choices are ready to save.' : 'Choose available or unavailable for each day.'}</p><button onClick={save} disabled={!ready || updateAvailability.isPending} className="btn-primary" data-testid="button-save-availability">{updateAvailability.isPending ? 'Saving…' : 'Save availability'} <Check size={15} /></button></div>
    </div>
    <div className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-xs leading-5 text-muted-foreground"><CircleHelp size={16} className="mt-0.5 shrink-0" />Availability helps your manager plan ahead, but it isn’t a shift request. If something changes, send a request from your Requests page.</div>
    {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
  </div>;
}

function AcceptInvitePage() {
  const search = useSearch();
  const codeFromUrl = new URLSearchParams(search).get('code') ?? '';
  const [code, setCode] = useState(codeFromUrl);
  const [error, setError] = useState('');
  const accept = useAcceptTeamInvite();
  const client = useQueryClient();
  const [, setLocation] = useLocation();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    accept.mutate({ data: { inviteCode: code.trim() } }, { onSuccess: async () => {
      await client.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
      await client.invalidateQueries({ queryKey: getListTeamQueryKey() });
      setLocation('/app');
    }, onError: () => setError('That invite code didn’t work. Ask your manager for a fresh link.') });
  };
  return <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-8">
    <div className="w-full max-w-lg animate-rise">
      <div className="mb-7 flex justify-center"><Brand /></div>
      <Show when="signed-in">
        <form onSubmit={submit} className="surface soft-shadow p-6 md:p-8">
          <p className="eyebrow">A TEAM IS WAITING</p><h1 className="display-font mt-2 text-3xl font-extrabold">You’re invited.</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">Enter the invite code from your manager to join their ReMise workspace.</p>
          <label className="mt-6 block text-sm font-semibold">Invite code<input className="field mt-2" required value={code} onChange={e => setCode(e.target.value)} placeholder="Paste your invite code" data-testid="input-invite-code" /></label>
          {error && <p className="mt-3 text-sm text-destructive" role="alert" data-testid="status-invite-error">{error}</p>}
          <button className="btn-primary mt-5 w-full" disabled={accept.isPending || !code.trim()} data-testid="button-accept-invite">{accept.isPending ? 'Joining…' : 'Accept invitation'} <ArrowRight size={16} /></button>
        </form>
      </Show>
      <Show when="signed-out"><div className="surface p-7 text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#edf1e2] text-[#617843]"><Users size={23} /></div><h1 className="display-font mt-4 text-2xl font-bold">Join your team.</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">Sign in or create an account, then come back here to accept your invitation.</p><div className="mt-5 flex justify-center gap-2"><Link href={`/sign-in?redirect_url=${encodeURIComponent(`${basePath}/invites/accept?code=${code}`)}`} className="btn-secondary" data-testid="link-invite-sign-in">Sign in</Link><Link href={`/sign-up?redirect_url=${encodeURIComponent(`${basePath}/invites/accept?code=${code}`)}`} className="btn-primary" data-testid="link-invite-sign-up">Create account</Link></div></div></Show>
      <Link href="/" className="mt-5 flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="link-invite-home"><ArrowLeft size={14} /> Back to ReMise</Link>
    </div>
  </div>;
}

function SignInPage() {
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-4 py-8"><div className="mb-5"><Brand /></div><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />{import.meta.env.DEV && <p className="mt-4 max-w-[440px] text-center text-sm text-muted-foreground" data-testid="text-dev-verification-code">Demo verification code: <strong>424242</strong>. Enter it on the next screen; you don’t need to check your inbox.</p>}</div>;
}
function SignUpPage() {
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-4 py-8"><div className="mb-5"><Brand /></div><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div>;
}
function HomeRedirect() {
  return <><Show when="signed-in"><Redirect to="/app" /></Show><Show when="signed-out"><PublicHome /></Show></>;
}
function Protected({ children }: { children: ReactNode }) {
  return <><Show when="signed-in"><AppShell>{children}</AppShell></Show><Show when="signed-out"><Redirect to="/" /></Show></>;
}
function ProtectedRoute({ page }: { page: 'app' | 'schedule' | 'team' | 'requests' | 'my-shifts' | 'availability' }) {
  if (page === 'app') return <Protected><Dashboard /></Protected>;
  if (page === 'schedule') return <Protected><RoleGate role="manager"><SchedulePage /></RoleGate></Protected>;
  if (page === 'team') return <Protected><RoleGate role="manager"><TeamPage /></RoleGate></Protected>;
  if (page === 'requests') return <Protected><RequestsPage /></Protected>;
  if (page === 'availability') return <Protected><RoleGate role="employee"><AvailabilityPage /></RoleGate></Protected>;
  return <Protected><RoleGate role="employee"><EmployeeDashboard /></RoleGate></Protected>;
}
function RoleGate({ role, children }: { role: 'manager' | 'employee'; children: ReactNode }) {
  const { data: user, isLoading } = useGetCurrentUser();
  if (isLoading) return <LoadingBlock />;
  if (user?.role === role) return <>{children}</>;
  return <div className="surface p-8"><p className="eyebrow">NOT YOUR VIEW</p><h2 className="display-font mt-2 text-2xl font-bold">Let’s get you to the right place.</h2><p className="mt-2 text-sm text-muted-foreground">This page belongs to a different team role.</p><Link href="/app" className="btn-primary mt-5" data-testid="link-role-home">Back to my overview</Link></div>;
}

function Router() {
  const [, setLocation] = useLocation();
  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={clerkAppearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    localization={{
      signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to see what’s on this week.' } },
      signUp: { start: { title: 'Make room for a better week', subtitle: 'Create your ReMise account.' } },
    }}
    routerPush={(to: string) => setLocation(stripBase(to))}
    routerReplace={(to: string) => setLocation(stripBase(to), { replace: true })}
  >
    <QueryClientProvider client={queryClient}>
      <ClerkCacheSync />
      <RoutedBoundary>
        <Switch>
          <Route path="/" component={HomeRedirect} />
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/app"><ProtectedRoute page="app" /></Route>
          <Route path="/schedule"><ProtectedRoute page="schedule" /></Route>
          <Route path="/team"><ProtectedRoute page="team" /></Route>
          <Route path="/requests"><ProtectedRoute page="requests" /></Route>
          <Route path="/my-shifts"><ProtectedRoute page="my-shifts" /></Route>
          <Route path="/availability"><ProtectedRoute page="availability" /></Route>
          <Route path="/invites/accept"><AcceptInvitePage /></Route>
          <Route component={NotFound} />
        </Switch>
      </RoutedBoundary>
    </QueryClientProvider>
  </ClerkProvider>;
}

function App() {
  if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
  return <TooltipProvider>
    <WouterRouter base={basePath}>
      <Router />
    </WouterRouter>
    <Toaster />
  </TooltipProvider>;
}

export default App;
