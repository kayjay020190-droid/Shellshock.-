import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Cloud,
  Mic,
  Package,
  Radio,
  Sparkles,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { LiveAvatarPreview, type PresetAvatarId } from './LiveAvatarPreview';

interface LandingPageProps {
  initialSection?: 'overview' | 'pricing';
  userDisplayName: string | null;
  userEmail?: string | null;
  authBusy: boolean;
  onEnterStudio: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

const CAPABILITIES = [
  {
    icon: Video,
    title: 'Real-Time Face Mapping',
    body: 'Track yaw, pitch, roll, eye blinks, and mouth shape straight from your browser camera with smooth spring physics.',
  },
  {
    icon: Sparkles,
    title: 'AI WebGL Model Generator',
    body: 'Describe a character or attach a .glb, .gltf, or .obj file to generate a custom 3D avatar rig in seconds.',
  },
  {
    icon: Mic,
    title: 'Live Mic & Voice FX',
    body: 'Select any microphone, mix soundboard clips, add voice effects, and record synchronized .webm broadcast takes.',
  },
  {
    icon: Package,
    title: 'Exportable Avatar Bundles',
    body: 'Package your avatar spec, 3D model file, cutout calibration, physics, props, and OBS settings into one portable .zip.',
  },
  {
    icon: Cloud,
    title: 'Cloud Avatar Library',
    body: 'Sign in with Google to save and sync your AI avatars and stage presets across every machine you stream from.',
  },
  {
    icon: Radio,
    title: 'OBS Browser Source Ready',
    body: 'Switch to chroma green, chroma magenta, or transparent output and launch a clean ?obs=1 stage feed immediately.',
  },
];

const PRICING_TIERS = [
  {
    id: 'free',
    name: 'Creator',
    price: '$0',
    cadence: 'forever',
    summary: 'Everything you need to build, track, and stream your first live 3D avatar.',
    cta: 'Launch Studio',
    highlighted: false,
    features: [
      'Full live webcam face mapping & spring physics',
      'Built-in 3D rigs, warrior, bat, and SVG layers',
      'Microphone input, soundboard, and .webm recording',
      'Local avatar library + .zip bundle export & import',
      'Cloud sync for AI avatars with Google sign-in',
      'OBS chroma key and transparent stage output',
    ],
  },
  {
    id: 'pro',
    name: 'Pro Streamer',
    price: '$19',
    cadence: 'per month',
    summary: 'Built for daily broadcasters, VTubers, and creators selling custom avatar packs.',
    cta: 'Join Pro Waitlist',
    highlighted: true,
    features: [
      'Everything in Creator',
      'Commercial license to sell exported .zip avatar bundles',
      'Priority AI WebGL model generation queue',
      'Unlimited cloud avatar & scene preset libraries',
      'Unbranded OBS stage overlays & custom watermarks',
      'Early access to multi-camera & expression macros',
    ],
  },
  {
    id: 'studio',
    name: 'Agency & Team',
    price: '$49',
    cadence: 'per month',
    summary: 'Shared character libraries and white-label handoff for talent teams and studios.',
    cta: 'Request Studio Access',
    highlighted: false,
    features: [
      'Everything in Pro Streamer',
      'Up to 10 creator seats with shared preset vaults',
      'Client-ready avatar bundle handoff packages',
      'Dedicated brand voice & prop pack templates',
      'Direct onboarding and workflow support',
    ],
  },
];

export function LandingPage({
  initialSection = 'overview',
  userDisplayName,
  userEmail,
  authBusy,
  onEnterStudio,
  onSignIn,
  onSignOut,
}: LandingPageProps) {
  const [waitlistPlan, setWaitlistPlan] = useState<string | null>(null);
  const [waitlistEmail, setWaitlistEmail] = useState(userEmail || '');
  const [waitlistDone, setWaitlistDone] = useState(false);
  const [checkoutBusyPlan, setCheckoutBusyPlan] = useState<string | null>(null);
  const [billingNotice, setBillingNotice] = useState<string | null>(null);
  const [heroAvatar, setHeroAvatar] = useState<PresetAvatarId>('warrior');

  const HERO_AVATARS: { id: PresetAvatarId; label: string }[] = [
    { id: 'warrior', label: 'Warrior' },
    { id: 'sculpt', label: 'Sculptly' },
    { id: 'saiyan', label: 'Saiyan' },
    { id: 'frost', label: 'Frost' },
    { id: 'dog', label: 'Dog' },
    { id: 'tactical', label: 'Tactical' },
  ];

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectPaidPlan = async (planId: 'pro' | 'studio' | 'credits', label: string) => {
    setCheckoutBusyPlan(planId);
    setBillingNotice(null);
    try {
      const res = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planId, email: userEmail || '' }),
      });
      const data = (await res.json()) as { url?: string; configured?: boolean; error?: string };
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      if (data.configured === false) {
        setWaitlistPlan(label);
        setWaitlistDone(false);
        return;
      }
      setBillingNotice(data.error || 'Could not start checkout right now.');
    } catch {
      setWaitlistPlan(label);
      setWaitlistDone(false);
    } finally {
      setCheckoutBusyPlan(null);
    }
  };

  const handleWaitlistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!waitlistEmail.trim()) return;
    setWaitlistDone(true);
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 font-sans selection:bg-amber-500/30 selection:text-amber-200">
      <header className="sticky top-0 z-30 h-16 border-b border-white/[0.08] bg-[#0B0E14]/95">
        <div className="max-w-6xl mx-auto h-full px-6 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 shrink-0">
            <span className="w-7 h-7 rounded-md bg-amber-500 text-slate-950 font-display font-bold text-sm flex items-center justify-center">
              S
            </span>
            <span className="font-display font-semibold tracking-tight text-white text-base">
              ShellCast Studio
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-400">
            <button
              type="button"
              onClick={() => scrollTo('capabilities')}
              className="hover:text-white transition-colors"
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollTo('workflow')}
              className="hover:text-white transition-colors"
            >
              Workflow
            </button>
            <button
              type="button"
              onClick={() => scrollTo('pricing')}
              className="hover:text-white transition-colors"
            >
              Pricing
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {userDisplayName ? (
              <button
                type="button"
                onClick={onSignOut}
                className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-white/5 transition-colors"
              >
                <UserCheck className="w-3.5 h-3.5 text-amber-400" />
                <span className="max-w-[110px] truncate">{userDisplayName}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignIn}
                className="hidden sm:inline-flex items-center text-xs font-medium text-slate-300 hover:text-white px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors disabled:opacity-50"
              >
                {authBusy ? 'Signing in...' : 'Sign In'}
              </button>
            )}
            <button
              type="button"
              onClick={onEnterStudio}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
            >
              Open Studio
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-white/[0.06]">
          <div className="max-w-6xl mx-auto px-6 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-amber-400">
                Browser Broadcast Rig · Live Face Mapping · Cloud Sync
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight leading-[1.08] text-white">
                Turn your webcam into a studio-grade 3D stream avatar.
              </h1>
              <p className="text-base text-slate-300 leading-relaxed max-w-xl">
                ShellCast Studio combines real-time face tracking, an AI WebGL model generator, live microphone mixing, portable .zip avatar bundles, and cloud saves — directly in your browser with zero heavy desktop installs.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onEnterStudio}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
                >
                  Open Live Studio
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTo('pricing')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/[0.06] text-slate-100 text-sm font-medium hover:bg-white/[0.1] border border-white/10 transition-colors"
                >
                  Compare Plans
                </button>
              </div>
              <p className="text-xs text-slate-400 pt-1">
                OBS Browser Source ready · Exports portable .zip avatar packs · Works with .glb and .obj models
              </p>
            </div>

            <div className="lg:col-span-6 space-y-3">
              <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0E121A] aspect-[16/10] relative">
                <LiveAvatarPreview
                  preset={heroAvatar}
                  mode="live"
                  interactive
                  width={640}
                  height={400}
                  className="w-full h-full"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {HERO_AVATARS.map((av) => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setHeroAvatar(av.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        heroAvatar === av.id
                          ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                          : 'bg-[#10141D] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {av.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500">Move cursor to look around</span>
              </div>
            </div>
          </div>
        </section>

        <section id="capabilities" className="max-w-6xl mx-auto px-6 py-20 md:py-24">
          <div className="max-w-2xl mb-14 space-y-3">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-amber-400">
              Built for Creators
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              One studio for tracking, sculpting, audio, and delivery.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {CAPABILITIES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="space-y-3 border-t border-white/[0.08] pt-6">
                <Icon className="w-5 h-5 text-amber-400" strokeWidth={1.75} />
                <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="workflow" className="border-y border-white/[0.06] bg-[#0E121A]">
          <div className="max-w-6xl mx-auto px-6 py-20 md:py-24 space-y-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6">
                <div className="rounded-xl overflow-hidden border border-white/10 bg-[#12161F] grid grid-cols-2 gap-px">
                  <LiveAvatarPreview preset="saiyan" mode="snapshot" width={360} height={320} className="w-full aspect-[4/3]" />
                  <LiveAvatarPreview preset="tactical" mode="snapshot" width={360} height={320} className="w-full aspect-[4/3]" yawOffset={-0.25} />
                  <LiveAvatarPreview preset="cat" mode="snapshot" width={360} height={320} className="w-full aspect-[4/3]" yawOffset={0.18} />
                  <LiveAvatarPreview preset="driver" mode="snapshot" width={360} height={320} className="w-full aspect-[4/3]" yawOffset={-0.18} />
                </div>
              </div>
              <div className="lg:col-span-6 space-y-5">
                <p className="text-xs font-mono uppercase tracking-[0.18em] text-amber-400">
                  Create · Save · Package
                </p>
                <h2 className="font-display text-3xl font-semibold tracking-tight text-white">
                  Generate custom 3D rigs and export sellable avatar bundles.
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Prompt the AI WebGL generator or drop in your own .glb and .obj files. When a look is dialed in, save it to your cloud library or export a single .zip bundle containing the avatar spec, 3D geometry, cutout calibration, spring physics, props, preview snapshot, and OBS setup guide.
                </p>
                <button
                  type="button"
                  onClick={onEnterStudio}
                  className="inline-flex items-center gap-2 text-sm font-medium text-amber-400 hover:text-amber-300 transition-colors"
                >
                  Try the AI model generator
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 order-2 lg:order-1 space-y-5">
                <p className="text-xs font-mono uppercase tracking-[0.18em] text-amber-400">
                  Audio · Stage · Record
                </p>
                <h2 className="font-display text-3xl font-semibold tracking-tight text-white">
                  Clean mic capture and one-click OBS staging.
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Route your preferred microphone with live gain and mute controls, trigger soundboard cues, shape your voice with built-in FX, and capture mixed .webm takes directly from the stage. Toggle chroma key or alpha background and paste the stage URL straight into OBS Studio.
                </p>
                <button
                  type="button"
                  onClick={onEnterStudio}
                  className="inline-flex items-center gap-2 text-sm font-medium text-amber-400 hover:text-amber-300 transition-colors"
                >
                  Configure your stage
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="lg:col-span-6 order-1 lg:order-2">
                <div className="rounded-xl overflow-hidden border border-white/10 bg-[#12161F]">
                  <LiveAvatarPreview
                    preset="frost"
                    mode="live"
                    accessories={{ headset: true, rageMode: false }}
                    width={600}
                    height={450}
                    className="w-full aspect-[4/3]"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="pricing"
          className={`max-w-6xl mx-auto px-6 py-20 md:py-24 ${initialSection === 'pricing' ? 'scroll-mt-16' : ''}`}
        >
          <div className="max-w-2xl mb-14 space-y-3">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-amber-400">
              Simple Pricing
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Start free. Scale when you stream or sell packs.
            </h2>
            <p className="text-sm text-slate-400">
              Every plan runs right in the browser with no mandatory downloads. Paid billing is rolling out in early access — reserve your tier below.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.id}
                className={`rounded-xl p-7 flex flex-col border ${
                  tier.highlighted
                    ? 'bg-[#141925] border-amber-500/60'
                    : 'bg-[#10141D] border-white/[0.08]'
                }`}
              >
                <div className="space-y-2 pb-6 border-b border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xl font-semibold text-white">{tier.name}</h3>
                    {tier.highlighted && (
                      <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-amber-400">
                        Recommended
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2 pt-2">
                    <span className="font-mono text-4xl font-semibold tracking-tight text-white tabular-nums">
                      {tier.price}
                    </span>
                    <span className="text-xs text-slate-400">{tier.cadence}</span>
                  </div>
                  <p className="text-sm text-slate-400 pt-1 leading-relaxed">{tier.summary}</p>
                </div>

                <ul className="py-6 space-y-3 flex-1">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-300">
                      <Check className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" strokeWidth={2} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={checkoutBusyPlan === tier.id}
                  onClick={() => {
                    if (tier.id === 'free') {
                      onEnterStudio();
                    } else {
                      void handleSelectPaidPlan(tier.id as 'pro' | 'studio', tier.name);
                    }
                  }}
                  className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-60 ${
                    tier.highlighted
                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      : 'bg-white/[0.06] text-white hover:bg-white/[0.12] border border-white/10'
                  }`}
                >
                  {checkoutBusyPlan === tier.id ? 'Opening Checkout...' : tier.cta}
                </button>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl bg-[#10141D] border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-white">
                One-time AI Generation Credit Pack
              </h3>
              <p className="text-xs text-slate-400">
                Prefer pay-as-you-go? Add 50 extra WebGL avatar generations with no monthly subscription.
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <span className="font-mono text-2xl font-semibold text-white tabular-nums">$9</span>
              <button
                type="button"
                disabled={checkoutBusyPlan === 'credits'}
                onClick={() => void handleSelectPaidPlan('credits', '50 Credit Pack')}
                className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-semibold text-white transition-colors disabled:opacity-60"
              >
                {checkoutBusyPlan === 'credits' ? 'Opening...' : 'Buy Credits'}
              </button>
            </div>
          </div>
          {billingNotice && (
            <p className="mt-4 text-xs text-amber-300">{billingNotice}</p>
          )}
        </section>
      </main>

      <footer className="border-t border-white/[0.08] py-10 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2.5">
            <span className="w-5 h-5 rounded bg-amber-500 text-slate-950 font-display font-bold text-[11px] flex items-center justify-center">
              S
            </span>
            <span className="text-slate-300 font-medium">ShellCast Studio</span>
          </div>
          <div className="flex items-center gap-6">
            <button type="button" onClick={onEnterStudio} className="hover:text-white transition-colors">
              Studio
            </button>
            <button type="button" onClick={() => scrollTo('capabilities')} className="hover:text-white transition-colors">
              Capabilities
            </button>
            <button type="button" onClick={() => scrollTo('pricing')} className="hover:text-white transition-colors">
              Pricing
            </button>
          </div>
        </div>
      </footer>

      {waitlistPlan && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-[#121722] border border-white/10 p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  {waitlistPlan} Early Access
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Checkout is not live yet. Leave your email to be notified when {waitlistPlan} opens.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaitlistPlan(null)}
                className="p-1 text-slate-400 hover:text-white transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {waitlistDone ? (
              <div className="space-y-4 pt-2">
                <p className="text-sm text-amber-300">
                  Thanks — we recorded your interest locally for {waitlistPlan}. Continue using the free Studio anytime.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setWaitlistPlan(null);
                    setWaitlistEmail('');
                  }}
                  className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
                >
                  Back to Pricing
                </button>
              </div>
            ) : (
              <form onSubmit={handleWaitlistSubmit} className="space-y-3 pt-1">
                <input
                  type="email"
                  required
                  value={waitlistEmail}
                  onChange={(e) => setWaitlistEmail(e.target.value)}
                  placeholder="you@studio.com"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
                >
                  Reserve Early Access
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
