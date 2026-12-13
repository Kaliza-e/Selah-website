import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Download,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Layers,
  Lock,
  Menu,
  RefreshCw,
  Repeat,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  X
} from 'lucide-react'
import {
  BASELINE_HISTORY,
  BASELINE_RELEASE,
  BASELINE_RELEASES,
  detectVisitorOS,
  fetchReleasesData,
  formatReleaseDate,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
  isValidReleaseDownloadUrl,
  parseReleaseNotesSections,
  pickPrimaryAssetForOS,
  type DetectedOS,
  type ReleaseAssetEntry,
  type ReleaseSummary
} from './lib/releases'

type RouteId = 'home' | 'features' | 'download' | 'releases' | 'support' | 'privacy'

const ROUTE_PATHS: Record<RouteId, string> = {
  home: '/',
  features: '/features',
  download: '/download',
  releases: '/releases',
  support: '/support',
  privacy: '/privacy'
}

function resolveRouteFromPath(pathname: string): RouteId {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/features') return 'features'
  if (clean === '/download') return 'download'
  if (clean === '/releases' || clean === '/updates') return 'releases'
  if (clean === '/support' || clean === '/docs') return 'support'
  if (clean === '/privacy') return 'privacy'
  return 'home'
}

const OS_META: Record<
  DetectedOS,
  {
    name: string
    subtitle: string
    installSteps: string[]
    securityNote: string
    requirements: string[]
  }
> = {
  windows: {
    name: 'Windows',
    subtitle: 'NSIS Setup installer (.exe) and Portable executable for 64-bit Windows 10 and 11',
    installSteps: [
      'Download the Windows Setup installer (.exe) for Start Menu and desktop shortcut integration, or the Portable (.exe) build to run without installing.',
      'Run the downloaded file. Your local SQLite database is stored safely in %APPDATA%\\Selah (never inside temporary installation folders).',
      'When upgrading from an earlier release, Selah backs up your database before applying schema migrations automatically.'
    ],
    securityNote:
      'Unsigned open-source Windows builds may show a Microsoft Defender SmartScreen prompt. Verify the SHA-256 hash against SHA256SUMS.txt before choosing "More info" and "Run anyway".',
    requirements: [
      'Windows 10 or Windows 11 (64-bit x64)',
      '200 MB free disk space',
      '4 GB RAM recommended',
      'Works offline after installation'
    ]
  },
  macos: {
    name: 'macOS',
    subtitle: 'Apple Silicon (arm64) and Intel (x64) disk images (.dmg) and ZIP archives',
    installSteps: [
      'Choose Apple Silicon (arm64) for M1, M2, M3, and M4 Macs, or Intel (x64) for Intel-based Macs.',
      'Open the .dmg image and drag Selah.app into your Applications folder.',
      'Your SQLite database lives in ~/Library/Application Support/Selah and remains intact across updates.'
    ],
    securityNote:
      'Unsigned macOS builds without Apple notarization trigger Gatekeeper on first open. Control-click Selah.app in Finder, select "Open", and confirm after verifying the SHA-256 checksum.',
    requirements: [
      'macOS 12 Monterey or newer',
      'Apple Silicon (arm64) or Intel (x64)',
      '250 MB free disk space',
      '4 GB RAM recommended'
    ]
  },
  linux: {
    name: 'Linux',
    subtitle: 'AppImage, Debian/Ubuntu (.deb), and Fedora/RHEL (.rpm) packages for 64-bit x64 Linux',
    installSteps: [
      'AppImage: Run chmod +x selah-*.AppImage && ./selah-*.AppImage (requires libfuse2 on Ubuntu 22.04+).',
      'Debian / Ubuntu: Install via sudo apt install ./selah-*.deb.',
      'Fedora / RHEL: Install via sudo dnf install ./selah-*.rpm. Local data persists in ~/.config/Selah.'
    ],
    securityNote:
      'Compare the downloaded package SHA-256 checksum with SHA256SUMS.txt from the GitHub Release before granting execute permissions or installing system-wide.',
    requirements: [
      '64-bit Linux (Ubuntu 20.04+, Debian 11+, Fedora 38+)',
      'x86_64 (x64) architecture',
      'X11 or Wayland desktop with libnotify support',
      '200 MB free disk space'
    ]
  }
}

const FEATURE_INVENTORY = [
  {
    icon: Sparkles,
    title: 'My Day & Daily Planning',
    status: 'Available',
    summary:
      'Start each morning with a clear daily plan. Pull overdue, upcoming, or important tasks into My Day without duplicating records, and keep completed tasks separated from active pending work.'
  },
  {
    icon: CheckCircle2,
    title: 'Task Management, Steps & Bulk Actions',
    status: 'Available',
    summary:
      'Organize tasks with priorities, due dates, custom time pickers, subtasks, personal lists, and full lifecycle states (pending, in progress, completed, archived). Select multiple tasks to complete, archive, favorite, or delete transactionally with Undo.'
  },
  {
    icon: Repeat,
    title: 'Reliable Recurrence & Persistent Reminders',
    status: 'Available',
    summary:
      'Schedule daily, weekday, weekly, monthly (month-end safe), yearly, and custom recurring tasks. Notifications verify live task state in SQLite before firing so completed or deleted tasks never trigger stale alerts.'
  },
  {
    icon: CalendarDays,
    title: 'Calendar, Timetable & Schedule Import / Export',
    status: 'Available',
    summary:
      'Import schedules from ICS, CSV, XLSX, DOCX, PDF, and scanned images with local OCR. Review detected dates, timezones, and potential duplicates before saving, and export schedules to ICS, CSV, Excel, or printable PDF.'
  },
  {
    icon: Heart,
    title: 'Unified Important & Favorites',
    status: 'Available',
    summary:
      'Star tasks, Bible verses, personal reminders, reflections, and goals from anywhere in Selah and review or manage them in one searchable Important & Favorites view backed by a single SQLite source of truth.'
  },
  {
    icon: BookOpen,
    title: 'Selah Moments, Reflection Journal & Goals',
    status: 'Available',
    summary:
      'Step away from busyness with Words for the Soul, Weekly Reflection prompts, Goals & Intentions with milestones, For Difficult Days encouragement, and date-sealed Messages to Future Self.'
  },
  {
    icon: ImageIcon,
    title: 'Background Personalization & Themes',
    status: 'Available',
    summary:
      'Choose between calibrated Dark and Light Midnight Lavender themes, curated offline scenes, verified public-domain KJV and WEB Bible verse backdrops, or import your own personal images with dimming, position, and zoom controls.'
  },
  {
    icon: Timer,
    title: 'Focus Timer & Free-Time Companion',
    status: 'Available',
    summary:
      'Run focused work and Pomodoro sessions tied directly to tasks, log study time automatically, and receive quiet-hours-aware suggestions during open gaps between classes.'
  },
  {
    icon: Layers,
    title: 'Mobile Companion (Android & iOS)',
    status: 'In Progress',
    summary:
      'Shared domain logic and Capacitor configuration are prepared in the repository. Native Android and iOS builds are in development and will be listed in the Download Center only once tested installers are published.'
  }
]

const GALLERY_ITEMS = [
  {
    id: 'desktop-workspace',
    label: 'Calm Desk Companion',
    src: '/images/desk-hero.jpg',
    caption: 'Selah is designed to sit quietly alongside your study and daily work without clutter or distraction.'
  },
  {
    id: 'focus-session',
    label: 'Focused Study Flow',
    src: '/images/focus-setup.jpg',
    caption: 'Combine intentional planning, Pomodoro focus blocks, and brief moments of reflection throughout the day.'
  }
]

const FAQS = [
  {
    q: 'What is Selah?',
    a: 'Selah is a local-first Christian productivity, planning, and reflection desktop application. It brings together daily task management, schedules, reminders, focus sessions, and Selah Moments in one calm workspace.'
  },
  {
    q: 'Which operating systems are supported?',
    a: 'Selah currently publishes desktop builds for Windows (64-bit Setup & Portable), macOS (Apple Silicon arm64 and Intel x64 DMG/ZIP), and Linux (x64 AppImage, DEB, and RPM). Mobile Android and iOS support via Capacitor is in development and not yet published.'
  },
  {
    q: 'Is Selah free?',
    a: 'Yes. Selah is open source under the MIT license and free to download, use, inspect, and build from source on GitHub.'
  },
  {
    q: 'Where is my data stored and do I need an internet connection?',
    a: 'All tasks, schedules, reflections, reminders, and settings are stored locally on your device in an SQLite database inside your operating system userData directory. Selah works offline; an internet connection is only used if you manually check for updates.'
  },
  {
    q: 'How do updates work and will they erase my data?',
    a: 'Your SQLite database is stored separately from the application binaries, and Selah creates rolling automatic backups before running schema migrations. You can download new versions from the Download Center or GitHub Releases without losing saved data.'
  },
  {
    q: 'How do I back up and restore my information?',
    a: 'Open Settings in Selah to export a standard JSON backup or a password-protected AES-256-GCM encrypted backup (.enc). You can restore in Replace or Merge mode at any time.'
  },
  {
    q: 'How do I report a bug or request a feature?',
    a: 'Report issues or share suggestions on the official GitHub Issues page so every problem can be tracked transparently alongside upcoming releases.'
  }
]

export default function App() {
  const [route, setRoute] = useState<RouteId>(() => resolveRouteFromPath(window.location.pathname))
  const [visitorOS] = useState<DetectedOS>(() => detectVisitorOS())
  const [selectedOS, setSelectedOS] = useState<DetectedOS>(() => detectVisitorOS())
  const [latest, setLatest] = useState<ReleaseSummary | null>(() => BASELINE_RELEASE)
  const [allReleases, setAllReleases] = useState<ReleaseSummary[]>(() => BASELINE_RELEASES)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [copiedHashId, setCopiedHashId] = useState<string | null>(null)
  const [expandedReleaseTag, setExpandedReleaseTag] = useState<string | null>(() => BASELINE_RELEASE.tagName)
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0)
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const navigate = useCallback((next: RouteId) => {
    setRoute(next)
    setMobileMenuOpen(false)
    const targetPath = ROUTE_PATHS[next]
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const onPopState = () => setRoute(resolveRouteFromPath(window.location.pathname))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const loadReleases = useCallback(async (forceRefresh = false, signal?: AbortSignal) => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const result = await fetchReleasesData({ forceRefresh, signal })
      if (result.latest?.hasAnyAssets) {
        setLatest(result.latest)
        setExpandedReleaseTag(prev => prev || result.latest?.tagName || null)
      }
      if (result.allReleases && result.allReleases.length > 0) {
        setAllReleases(result.allReleases)
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
      setErrorMsg('Live GitHub release check could not refresh right now. Displaying the latest verified published release.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadReleases(false, controller.signal)
    return () => controller.abort()
  }, [loadReleases])

  const primaryVisitorAsset = useMemo(
    () => pickPrimaryAssetForOS(latest, visitorOS),
    [latest, visitorOS]
  )

  const selectedOSAssets = useMemo(() => {
    const list = latest?.assetsByOS[selectedOS] || []
    return list.filter(a => isValidReleaseDownloadUrl(a.url))
  }, [latest, selectedOS])

  const handleCopySha = async (asset: ReleaseAssetEntry) => {
    if (!asset.sha256) return
    try {
      await navigator.clipboard.writeText(asset.sha256)
      setCopiedHashId(asset.id)
      window.setTimeout(() => {
        setCopiedHashId(prev => (prev === asset.id ? null : prev))
      }, 2000)
    } catch {
      // Clipboard unavailable
    }
  }

  const navItems: Array<{ id: RouteId; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'features', label: 'Features' },
    { id: 'download', label: 'Download' },
    { id: 'releases', label: 'Releases' },
    { id: 'support', label: 'Support' },
    { id: 'privacy', label: 'Privacy' }
  ]

  return (
    <div className="site-shell">
      {/* Header */}
      <header className="site-header">
        <div className="container header-inner">
          <a
            href="/"
            className="brand-link"
            onClick={e => {
              e.preventDefault()
              navigate('home')
            }}
          >
            <img src="/icon.png" alt="Selah" className="brand-icon" />
            <span>Selah</span>
          </a>

          <nav className="site-nav" aria-label="Primary Navigation">
            {navItems.map(item => (
              <a
                key={item.id}
                href={ROUTE_PATHS[item.id]}
                className={`nav-link ${route === item.id ? 'active' : ''}`}
                onClick={e => {
                  e.preventDefault()
                  navigate(item.id)
                }}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="header-actions">
            <button type="button" className="btn-primary btn-small" onClick={() => navigate('download')}>
              <Download size={14} />
              <span>Download {latest?.tagName || ''}</span>
            </button>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(prev => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        <div className={`mobile-drawer ${mobileMenuOpen ? 'open' : ''}`}>
          {navItems.map(item => (
            <a
              key={item.id}
              href={ROUTE_PATHS[item.id]}
              className={`nav-link ${route === item.id ? 'active' : ''}`}
              onClick={e => {
                e.preventDefault()
                navigate(item.id)
              }}
            >
              {item.label}
            </a>
          ))}
        </div>
      </header>

      <main className="site-main">
        {/* ================= HOME ================= */}
        {route === 'home' && (
          <>
            <section className="hero-section">
              <div className="container hero-grid">
                <div>
                  <h1 className="page-title">Plan your day with peace, clarity, and intention</h1>
                  <p className="section-lead">
                    Selah is a local-first Christian productivity, planning, and reflection desktop app. Organize your tasks,
                    timetables, and reminders alongside quiet moments of Scripture, gratitude, and personal growth.
                  </p>

                  <div className="hero-actions">
                    {primaryVisitorAsset && isValidReleaseDownloadUrl(primaryVisitorAsset.url) ? (
                      <a href={primaryVisitorAsset.url} className="btn-primary">
                        <Download size={16} />
                        <span>Download for {OS_META[visitorOS].name} ({latest?.tagName})</span>
                      </a>
                    ) : (
                      <button type="button" className="btn-primary" onClick={() => navigate('download')}>
                        <Download size={16} />
                        <span>View Available Downloads</span>
                      </button>
                    )}

                    <button type="button" className="btn-secondary" onClick={() => navigate('features')}>
                      <span>Explore Features</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>

                  <div className="hero-meta">
                    <span>Latest published release: {latest?.tagName || 'v0.3.8'}</span>
                    <span>Windows, macOS &amp; Linux</span>
                    <span>Local SQLite • Free &amp; Open Source</span>
                  </div>
                </div>

                <div className="hero-visual">
                  <img
                    src={GALLERY_ITEMS[activeGalleryIdx].src}
                    alt={GALLERY_ITEMS[activeGalleryIdx].label}
                  />
                  <div className="hero-visual-caption">
                    <span>{GALLERY_ITEMS[activeGalleryIdx].caption}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Core Pillars */}
            <section className="section section-alt">
              <div className="container">
                <h2 className="section-title">Designed for steady work and unhurried reflection</h2>
                <p className="section-lead">
                  Most productivity apps push constant urgency. Selah pairs dependable daily organization with space to pause.
                </p>

                <div className="grid-3" style={{ marginTop: 32 }}>
                  <div className="surface-panel">
                    <CheckCircle2 size={20} color="var(--accent-lavender)" />
                    <h3 style={{ fontSize: 18, marginTop: 12 }}>Dependable Daily Planning</h3>
                    <p style={{ fontSize: 14.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                      My Day, Planned, Important &amp; Favorites, task steps, recurrence, bulk actions, and persistent notifications
                      that never buzz for completed tasks.
                    </p>
                  </div>

                  <div className="surface-panel">
                    <BookOpen size={20} color="var(--accent-gold)" />
                    <h3 style={{ fontSize: 18, marginTop: 12 }}>Selah Moments &amp; Faith</h3>
                    <p style={{ fontSize: 14.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                      Words for the Soul, Weekly Reflections, Goals &amp; Intentions, For Difficult Days reminders, and date-sealed
                      Messages to Future Self.
                    </p>
                  </div>

                  <div className="surface-panel">
                    <Database size={20} color="var(--accent-lavender)" />
                    <h3 style={{ fontSize: 18, marginTop: 12 }}>Local-First &amp; Private</h3>
                    <p style={{ fontSize: 14.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                      Your data stays in SQLite on your own machine with automatic pre-migration backups, optional PIN lock, and
                      encrypted backup exports.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Gallery Preview */}
            <section className="section">
              <div className="container">
                <h2 className="section-title">A calm space built to work alongside you</h2>
                <p className="section-lead">
                  Switch between a compact floating desktop companion and the full dashboard with Dark and Light Midnight Lavender themes.
                </p>

                <div className="gallery-tabs" role="tablist">
                  {GALLERY_ITEMS.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={activeGalleryIdx === idx}
                      className={`tab-btn ${activeGalleryIdx === idx ? 'active' : ''}`}
                      onClick={() => setActiveGalleryIdx(idx)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="gallery-frame">
                  <img src={GALLERY_ITEMS[activeGalleryIdx].src} alt={GALLERY_ITEMS[activeGalleryIdx].label} />
                  <div className="hero-visual-caption">
                    <span>{GALLERY_ITEMS[activeGalleryIdx].caption}</span>
                    <button type="button" className="btn-secondary btn-small" onClick={() => navigate('features')}>
                      See full feature list
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* About Selah */}
            <section className="section section-alt">
              <div className="container grid-2">
                <div>
                  <h2 className="section-title">Why Selah exists</h2>
                  <p style={{ color: 'var(--text-secondary)', marginTop: 14 }}>
                    In the Psalms, the word <em>Selah</em> invites the reader to pause, weigh what matters, and breathe before
                    continuing. Selah was built around that same rhythm: handle your studies, work, and schedules faithfully,
                    without letting busyness crowd out gratitude, rest, or prayer.
                  </p>
                  <div className="scripture-block">
                    <p style={{ fontSize: 15.5, color: 'var(--text-primary)' }}>
                      &ldquo;This is the day which the LORD hath made; we will rejoice and be glad in it.&rdquo;
                    </p>
                    <p style={{ fontSize: 13.5, color: 'var(--accent-gold)', marginTop: 4, fontWeight: 600 }}>
                      Psalm 118:24 (KJV)
                    </p>
                  </div>
                </div>

                <div className="surface-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <h3 style={{ fontSize: 19 }}>Latest Published Release</h3>
                  <div style={{ fontSize: 14.5, color: 'var(--text-secondary)' }}>
                    <strong>{latest?.name || 'Selah'}</strong> ({latest?.tagName}) — published{' '}
                    {formatReleaseDate(latest?.publishedAt || null)}
                  </div>
                  <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>
                    Every release listed on this website is verified directly against GitHub Releases and SHA-256 checksums.
                    No release is shown as downloadable until its installers are published.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                    <button type="button" className="btn-primary btn-small" onClick={() => navigate('download')}>
                      <Download size={14} /> Go to Download Center
                    </button>
                    <button type="button" className="btn-secondary btn-small" onClick={() => navigate('releases')}>
                      View Release History
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* FAQ */}
            <section className="section">
              <div className="container">
                <h2 className="section-title">Frequently asked questions</h2>
                <div style={{ marginTop: 24 }}>
                  {FAQS.map((faq, idx) => (
                    <div key={faq.q} className="faq-item">
                      <button
                        type="button"
                        className="faq-trigger"
                        aria-expanded={openFaqIdx === idx}
                        onClick={() => setOpenFaqIdx(prev => (prev === idx ? null : idx))}
                      >
                        <span>{faq.q}</span>
                        <ChevronDown
                          size={16}
                          style={{
                            transform: openFaqIdx === idx ? 'rotate(180deg)' : 'none',
                            transition: 'transform 0.15s ease',
                            flexShrink: 0
                          }}
                        />
                      </button>
                      {openFaqIdx === idx && <p className="faq-answer">{faq.a}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {/* ================= FEATURES ================= */}
        {route === 'features' && (
          <section className="section">
            <div className="container">
              <h1 className="page-title">Features built into Selah</h1>
              <p className="section-lead">
                An accurate overview of what is implemented in the desktop application today and what is currently in progress.
              </p>

              <div style={{ marginTop: 32 }}>
                {FEATURE_INVENTORY.map(item => {
                  const Icon = item.icon
                  const isAvailable = item.status === 'Available'
                  return (
                    <div key={item.title} className="feature-row">
                      <div>
                        <div className="feature-heading">
                          <Icon size={18} color={isAvailable ? 'var(--accent-lavender)' : 'var(--accent-gold)'} />
                          <span>{item.title}</span>
                        </div>
                        <div style={{ marginTop: 8 }}>
                          <span className={`status-text ${isAvailable ? 'status-available' : 'status-progress'}`}>
                            {item.status}
                          </span>
                        </div>
                      </div>
                      <p style={{ color: 'var(--text-secondary)', fontSize: 15.5 }}>{item.summary}</p>
                    </div>
                  )
                })}
              </div>

              <div style={{ marginTop: 36, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button type="button" className="btn-primary" onClick={() => navigate('download')}>
                  <Download size={15} /> Download Selah
                </button>
                <button type="button" className="btn-secondary" onClick={() => navigate('releases')}>
                  Inspect Release Notes
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ================= DOWNLOAD CENTER ================= */}
        {route === 'download' && (
          <section className="section">
            <div className="container">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                <div>
                  <h1 className="page-title">Download Selah</h1>
                  <p className="section-lead">
                    Latest verified release: <strong>{latest?.tagName || 'v0.3.8'}</strong> ({formatReleaseDate(latest?.publishedAt || null)}).
                    All links point directly to published GitHub Release installers.
                  </p>
                </div>

                <button
                  type="button"
                  className="btn-secondary btn-small"
                  onClick={() => void loadReleases(true)}
                  disabled={loading}
                >
                  <RefreshCw size={14} />
                  <span>{loading ? 'Checking…' : 'Refresh Releases'}</span>
                </button>
              </div>

              {errorMsg && (
                <div className="notice-box warning" style={{ marginTop: 20 }}>
                  <AlertCircle size={16} color="var(--status-warning)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* OS Selector Tabs */}
              <div className="os-tabs" role="tablist" aria-label="Choose operating system">
                {(['windows', 'macos', 'linux'] as DetectedOS[]).map(os => {
                  const count = (latest?.assetsByOS[os] || []).length
                  return (
                    <button
                      key={os}
                      type="button"
                      role="tab"
                      aria-selected={selectedOS === os}
                      className={`tab-btn ${selectedOS === os ? 'active' : ''}`}
                      onClick={() => setSelectedOS(os)}
                    >
                      {OS_META[os].name}
                      {os === visitorOS ? ' (Detected)' : ''} • {count} {count === 1 ? 'package' : 'packages'}
                    </button>
                  )
                })}
              </div>

              <p style={{ marginTop: 14, color: 'var(--text-secondary)', fontSize: 15 }}>
                {OS_META[selectedOS].subtitle}
              </p>

              {/* Verified Assets for Selected OS */}
              {selectedOSAssets.length === 0 ? (
                <div className="notice-box warning" style={{ marginTop: 20 }}>
                  <ShieldAlert size={16} color="var(--status-warning)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>No published {OS_META[selectedOS].name} installer found for {latest?.tagName}.</strong>{' '}
                    Selah only shows download buttons when a verified binary exists on GitHub Releases. You can inspect all releases on{' '}
                    <a href={GITHUB_RELEASES_URL} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline', color: 'var(--accent-lavender)' }}>
                      GitHub Releases
                    </a>.
                  </div>
                </div>
              ) : (
                <div className="asset-list">
                  {selectedOSAssets.map((asset, idx) => (
                    <div key={asset.id} className={`asset-row ${idx === 0 ? 'primary' : ''}`}>
                      <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                        <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-primary)' }}>
                          {asset.label} {idx === 0 ? '— Recommended' : ''}
                        </div>
                        <div className="asset-meta">
                          {latest?.tagName} • {OS_META[asset.os].name} • {asset.arch} • {asset.format} • {asset.sizeLabel} • {formatReleaseDate(latest?.publishedAt || null)}
                        </div>
                        {asset.sha256 && (
                          <div className="sha-line">
                            <span>SHA-256: {asset.sha256}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopySha(asset)}
                              title="Copy SHA-256 hash"
                              style={{ color: 'var(--accent-lavender)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              {copiedHashId === asset.id ? <Check size={13} /> : <Copy size={13} />}
                            </button>
                          </div>
                        )}
                      </div>

                      <a href={asset.url} className={idx === 0 ? 'btn-primary' : 'btn-secondary'}>
                        <Download size={15} />
                        <span>Download</span>
                      </a>
                    </div>
                  ))}
                </div>
              )}

              {/* Checksum File Link */}
              {latest?.checksumFileUrl && isValidReleaseDownloadUrl(latest.checksumFileUrl) && (
                <div style={{ marginTop: 16 }}>
                  <a
                    href={latest.checksumFileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary btn-small"
                  >
                    <ShieldCheck size={14} />
                    <span>Download SHA256SUMS.txt</span>
                    <ExternalLink size={13} />
                  </a>
                </div>
              )}

              {/* Install Steps & Requirements */}
              <div className="grid-2" style={{ marginTop: 32 }}>
                <div className="surface-panel">
                  <h2 style={{ fontSize: 19 }}>Installation on {OS_META[selectedOS].name}</h2>
                  <ol style={{ marginTop: 12, paddingLeft: 20, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {OS_META[selectedOS].installSteps.map(step => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="surface-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <h2 style={{ fontSize: 19 }}>System Requirements</h2>
                    <ul style={{ marginTop: 10, paddingLeft: 20, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {OS_META[selectedOS].requirements.map(req => (
                        <li key={req}>{req}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="notice-box warning">
                    <ShieldAlert size={16} color="var(--status-warning)" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{OS_META[selectedOS].securityNote}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================= RELEASES & UPDATES ================= */}
        {route === 'releases' && (
          <section className="section">
            <div className="container">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                <div>
                  <h1 className="page-title">Releases &amp; Version History</h1>
                  <p className="section-lead">
                    Chronological release history retrieved from GitHub Releases and the published release manifest.
                  </p>
                </div>

                <a href={GITHUB_RELEASES_URL} target="_blank" rel="noreferrer" className="btn-secondary btn-small">
                  <span>All GitHub Releases</span>
                  <ExternalLink size={13} />
                </a>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 28 }}>
                {allReleases.map(rel => {
                  const isExpanded = expandedReleaseTag === rel.tagName
                  const notes = parseReleaseNotesSections(rel.body)
                  const supportedPlatforms = (['windows', 'macos', 'linux'] as DetectedOS[]).filter(
                    os => rel.assetsByOS[os].length > 0
                  )

                  return (
                    <div key={rel.tagName} className="release-card">
                      <button
                        type="button"
                        className="release-card-header"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedReleaseTag(isExpanded ? null : rel.tagName)}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 19, fontWeight: 700 }}>{rel.name}</span>
                            <span className={`status-text ${rel.prerelease ? 'status-progress' : 'status-available'}`}>
                              {rel.prerelease ? 'Pre-release' : rel.tagName === latest?.tagName ? 'Latest Stable' : 'Stable'}
                            </span>
                          </div>
                          <div style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 4 }}>
                            {rel.tagName} • Published {formatReleaseDate(rel.publishedAt)} •{' '}
                            {supportedPlatforms.length > 0
                              ? supportedPlatforms.map(p => OS_META[p].name).join(', ')
                              : 'Source tag only'}
                          </div>
                        </div>

                        <ChevronDown
                          size={18}
                          style={{
                            transform: isExpanded ? 'rotate(180deg)' : 'none',
                            transition: 'transform 0.15s ease',
                            flexShrink: 0
                          }}
                        />
                      </button>

                      {isExpanded && (
                        <div className="release-card-body">
                          {notes.features.length > 0 && (
                            <div style={{ marginTop: 14 }}>
                              <h3 style={{ fontSize: 15, color: 'var(--accent-lavender)' }}>New Features</h3>
                              <ul style={{ paddingLeft: 20, marginTop: 6, color: 'var(--text-secondary)' }}>
                                {notes.features.map(line => <li key={line}>{line}</li>)}
                              </ul>
                            </div>
                          )}

                          {notes.improvements.length > 0 && (
                            <div>
                              <h3 style={{ fontSize: 15, color: 'var(--accent-gold)' }}>Improvements</h3>
                              <ul style={{ paddingLeft: 20, marginTop: 6, color: 'var(--text-secondary)' }}>
                                {notes.improvements.map(line => <li key={line}>{line}</li>)}
                              </ul>
                            </div>
                          )}

                          {notes.fixes.length > 0 && (
                            <div>
                              <h3 style={{ fontSize: 15, color: 'var(--status-success)' }}>Bug Fixes</h3>
                              <ul style={{ paddingLeft: 20, marginTop: 6, color: 'var(--text-secondary)' }}>
                                {notes.fixes.map(line => <li key={line}>{line}</li>)}
                              </ul>
                            </div>
                          )}

                          {notes.general.length > 0 && (
                            <div style={{ marginTop: notes.features.length === 0 ? 14 : 0 }}>
                              <h3 style={{ fontSize: 15, color: 'var(--text-primary)' }}>Release Notes</h3>
                              <ul style={{ paddingLeft: 20, marginTop: 6, color: 'var(--text-secondary)' }}>
                                {notes.general.map(line => <li key={line}>{line}</li>)}
                              </ul>
                            </div>
                          )}

                          {rel.hasAnyAssets && (
                            <div>
                              <h3 style={{ fontSize: 15, color: 'var(--text-primary)', marginBottom: 8 }}>
                                Verified Installers ({rel.tagName})
                              </h3>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                {(['windows', 'macos', 'linux'] as DetectedOS[]).flatMap(os =>
                                  rel.assetsByOS[os]
                                    .filter(a => isValidReleaseDownloadUrl(a.url))
                                    .map(asset => (
                                      <a key={asset.id} href={asset.url} className="btn-secondary btn-small">
                                        <Download size={13} />
                                        <span>{asset.name} ({asset.sizeLabel})</span>
                                      </a>
                                    ))
                                )}
                              </div>
                            </div>
                          )}

                          <div>
                            <a href={rel.htmlUrl} target="_blank" rel="noreferrer" className="btn-secondary btn-small">
                              <span>View on GitHub</span>
                              <ExternalLink size={13} />
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {BASELINE_HISTORY.length > allReleases.length && (
                <p style={{ marginTop: 20, fontSize: 14, color: 'var(--text-muted)' }}>
                  Looking for older archived versions? Browse all historical tags on{' '}
                  <a href={GITHUB_RELEASES_URL} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-lavender)', textDecoration: 'underline' }}>
                    GitHub Releases
                  </a>.
                </p>
              )}
            </div>
          </section>
        )}

        {/* ================= SUPPORT & DOCUMENTATION ================= */}
        {route === 'support' && (
          <section className="section">
            <div className="container">
              <h1 className="page-title">Documentation &amp; Support</h1>
              <p className="section-lead">
                Practical guides for installing Selah, backing up your SQLite database, and troubleshooting common platform prompts.
              </p>

              <div className="grid-2" style={{ marginTop: 32 }}>
                <div className="surface-panel">
                  <h2 style={{ fontSize: 19 }}>Getting Started</h2>
                  <ol style={{ marginTop: 12, paddingLeft: 20, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <li>Download the verified installer for your operating system from the Download Center.</li>
                    <li>Start in My Day to capture today&rsquo;s priorities, or import an existing timetable/calendar (.ics, .csv, .xlsx, .pdf) under Schedule.</li>
                    <li>Open Selah Moments whenever you need a quiet verse, reflection prompt, or personal reminder.</li>
                    <li>Customize Dark/Light theme and optional backgrounds in Settings.</li>
                  </ol>
                </div>

                <div className="surface-panel">
                  <h2 style={{ fontSize: 19 }}>Backup &amp; Restore</h2>
                  <ul style={{ marginTop: 12, paddingLeft: 20, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <li>Automatic rolling backups are saved before startup migrations inside your local userData backups folder.</li>
                    <li>Use Settings &rarr; Export Backup (.json) for portable plain JSON backups.</li>
                    <li>Use Settings &rarr; Export Encrypted Backup (.enc) for password-protected AES-256-GCM archives.</li>
                    <li>Restore supports both Replace and Merge modes without deleting existing backups.</li>
                  </ul>
                </div>

                <div className="surface-panel">
                  <h2 style={{ fontSize: 19 }}>Troubleshooting</h2>
                  <ul style={{ marginTop: 12, paddingLeft: 20, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <li><strong>Windows SmartScreen / macOS Gatekeeper:</strong> Unsigned open-source builds require verifying the SHA-256 hash and allowing first launch.</li>
                    <li><strong>Desktop Notifications:</strong> Reminders fire while Selah is open or running in the system tray. If the app is fully quit, missed reminders reconcile on next launch.</li>
                    <li><strong>Linux AppImage:</strong> Ensure executable permissions (<code>chmod +x</code>) and <code>libfuse2</code> are installed.</li>
                  </ul>
                </div>

                <div className="surface-panel">
                  <h2 style={{ fontSize: 19 }}>Bug Reports &amp; Feedback</h2>
                  <p style={{ marginTop: 10, color: 'var(--text-secondary)' }}>
                    Found a bug or have a suggestion? Open an issue on GitHub with your Selah version, operating system, and steps to reproduce.
                  </p>
                  <div style={{ marginTop: 16 }}>
                    <a
                      href={`${GITHUB_REPO_URL}/issues`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary btn-small"
                    >
                      <span>Open GitHub Issues</span>
                      <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================= PRIVACY & TRUST ================= */}
        {route === 'privacy' && (
          <section className="section">
            <div className="container" style={{ maxWidth: 820 }}>
              <h1 className="page-title">Privacy &amp; Data Handling</h1>
              <p className="section-lead">
                An honest, exact description of how Selah stores and protects your information based on its actual implementation.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 32 }}>
                <div className="surface-panel">
                  <h2 style={{ fontSize: 19, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Database size={18} color="var(--accent-lavender)" /> Local-First SQLite Storage
                  </h2>
                  <p style={{ marginTop: 8, color: 'var(--text-secondary)' }}>
                    All tasks, schedules, timetables, reflections, goals, and personal reminders are stored locally in{' '}
                    <code>selah.sqlite</code> inside your operating system&rsquo;s application data directory (
                    <code>%APPDATA%\Selah</code> on Windows, <code>~/Library/Application Support/Selah</code> on macOS,{' '}
                    <code>~/.config/Selah</code> on Linux).
                  </p>
                </div>

                <div className="surface-panel">
                  <h2 style={{ fontSize: 19, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Lock size={18} color="var(--accent-gold)" /> Encryption &amp; App Lock Scope
                  </h2>
                  <p style={{ marginTop: 8, color: 'var(--text-secondary)' }}>
                    Daily plan notes and morning/evening journal entries are encrypted at rest using Electron&rsquo;s OS-backed{' '}
                    <code>safeStorage</code> when available on your platform. Optional PIN lock uses salted <code>scrypt</code>{' '}
                    hashing, and encrypted backup files use AES-256-GCM. Standard task titles and schedule tables remain in your
                    local SQLite file protected by your OS user account permissions.
                  </p>
                </div>

                <div className="surface-panel">
                  <h2 style={{ fontSize: 19, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ShieldCheck size={18} color="var(--status-success)" /> Zero Telemetry &amp; Network Usage
                  </h2>
                  <p style={{ marginTop: 8, color: 'var(--text-secondary)' }}>
                    Selah contains no analytics, no advertising SDKs, no cloud account requirement, and no background data
                    uploads. The desktop app only contacts GitHub&rsquo;s public Releases API when you explicitly click
                    &ldquo;Check for Updates&rdquo;.
                  </p>
                </div>

                <div className="surface-panel">
                  <h2 style={{ fontSize: 19 }}>Open Source License</h2>
                  <p style={{ marginTop: 8, color: 'var(--text-secondary)' }}>
                    Selah is released under the MIT License. You can inspect the complete source code, database migrations, and
                    build scripts at{' '}
                    <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-lavender)', textDecoration: 'underline' }}>
                      {GITHUB_REPO_URL}
                    </a>.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <div className="brand-link" style={{ fontSize: 18 }}>
              <img src="/icon.png" alt="Selah" className="brand-icon" style={{ width: 26, height: 26 }} />
              <span>Selah</span>
            </div>
            <p style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 8, maxWidth: 360 }}>
              Local-first Christian productivity, planning, and reflection companion.
            </p>
          </div>

          <div className="footer-links">
            {navItems.map(item => (
              <a
                key={item.id}
                href={ROUTE_PATHS[item.id]}
                onClick={e => {
                  e.preventDefault()
                  navigate(item.id)
                }}
              >
                {item.label}
              </a>
            ))}
            <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href={GITHUB_RELEASES_URL} target="_blank" rel="noreferrer">
              GitHub Releases
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
