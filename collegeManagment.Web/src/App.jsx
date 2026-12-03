import { startTransition, useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5262'
const audiences = ['All', 'Students', 'Faculty']

function localDateString() {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

function nextDate(value) {
  const date = new Date(`${value}T00:00:00`)
  date.setDate(date.getDate() + 1)
  return localDateStringFor(date)
}

function localDateStringFor(date) {
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

function emptyForm() {
  return {
    title: '',
    body: '',
    audience: 'All',
    publishedOn: localDateString(),
    expiration: '',
    isPinned: false,
  }
}

async function apiRequest(path, options) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  })

  if (!response.ok) {
    const data = await response.json()
    const validationMessage = Object.values(data.errors || {})
      .flat()
      .join(' ')
    throw new Error(data.message || validationMessage || data.title || `Request failed (${response.status}).`)
  }

  if (response.status === 204) {
    return null
  }

  return response.json()
}

function formatDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function App() {
  const [notices, setNotices] = useState([])
  const [pinnedNotices, setPinnedNotices] = useState([])
  const [filter, setFilter] = useState('All')
  const [isLoading, setIsLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [now] = useState(() => new Date())

  const loadNotices = useCallback(async () => {
    const [allNotices, pinned] = await Promise.all([
      apiRequest('/api/notices'),
      apiRequest('/api/notices/pinned'),
    ])
    startTransition(() => {
      setNotices(allNotices)
      setPinnedNotices(pinned)
    })
  }, [])

  useEffect(() => {
    loadNotices()
      .catch((requestError) => startTransition(() => setError(requestError.message)))
      .finally(() => startTransition(() => setIsLoading(false)))
  }, [loadNotices])

  const visibleNotices = useMemo(
    () => filter === 'All' ? notices : notices.filter((notice) => notice.audience === filter),
    [filter, notices],
  )

  function updateForm(event) {
    const { name, value, checked, type } = event.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  async function createNotice(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setIsSaving(true)

    try {
      await apiRequest('/api/notices', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          expiration: form.expiration || null,
        }),
      })
      await loadNotices()
      setIsModalOpen(false)
      setForm(emptyForm())
      setSuccess('Your notice has been published.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function togglePinned(notice) {
    setError('')
    setSuccess('')
    try {
      await apiRequest(`/api/notices/${notice.id}/${notice.isPinned ? 'unpin' : 'pin'}`, {
        method: 'POST',
      })
      await loadNotices()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#top" aria-label="CampusHub home">
          <span className="brand-mark">C</span>
          <span>campus<span className="brand-light">hub</span></span>
        </a>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <a className="nav-item" href="#top">
            <span className="nav-icon">⌂</span>
            Overview
          </a>
          <a className="nav-item active" href="#notices">
            <span className="nav-icon">▤</span>
            Notices
            <span className="nav-count">{notices.length}</span>
          </a>
          <a className="nav-item" href="#pinned">
            <span className="nav-icon">⌑</span>
            Pinned
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-icon">i</span>
            <div>
              <strong>Need a hand?</strong>
              <span>Contact your campus admin</span>
            </div>
          </div>
          <div className="profile">
            <div className="avatar">AD</div>
            <div className="profile-copy">
              <strong>Campus Admin</strong>
              <span>Administrator</span>
            </div>
            <span className="profile-more">···</span>
          </div>
        </div>
      </aside>

      <main className="main-content" id="top">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>Communication</strong></div>
          <div className="topbar-right">
            <span className="today-label">{now.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
            <div className="top-avatar">AD</div>
          </div>
        </header>

        <div className="page-wrap">
          <section className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" /> CAMPUS COMMUNICATION</div>
              <h1>Notice board</h1>
              <p>Keep students and faculty in the loop with timely campus updates.</p>
            </div>
            <button className="primary-button" type="button" onClick={() => { setError(''); setIsModalOpen(true) }}>
              <span className="plus">+</span>
              Create notice
            </button>
          </section>

          {error && !isModalOpen && (
            <div className="alert alert-error" role="alert">
              <span>{error}</span>
              <button type="button" aria-label="Dismiss error" onClick={() => setError('')}>×</button>
            </div>
          )}
          {success && (
            <div className="alert alert-success" role="status">
              <span>{success}</span>
              <button type="button" aria-label="Dismiss message" onClick={() => setSuccess('')}>×</button>
            </div>
          )}

          <section className="stats-row" aria-label="Notice summary">
            <div className="stat-card">
              <div className="stat-icon stat-icon-blue">▤</div>
              <div><span className="stat-label">Active notices</span><strong>{notices.length}</strong></div>
              <span className="stat-note">visible to campus</span>
            </div>
            <div className="stat-card">
              <div className="stat-icon stat-icon-amber">⌑</div>
              <div><span className="stat-label">Pinned notices</span><strong>{pinnedNotices.length}<small> / 3</small></strong></div>
              <span className="stat-note">on the dashboard</span>
            </div>
            <div className="stat-card">
              <div className="stat-icon stat-icon-green">◷</div>
              <div><span className="stat-label">Audiences</span><strong>3</strong></div>
              <span className="stat-note">All, Students, Faculty</span>
            </div>
          </section>

          <section className="pinned-section" id="pinned">
            <div className="section-heading">
              <div>
                <div className="section-title-row"><span className="section-symbol pinned-symbol">⌑</span><h2>Pinned on dashboard</h2></div>
                <p className="section-subtitle">The most important updates, front and center.</p>
              </div>
              <span className="limit-badge">{pinnedNotices.length} of 3 slots</span>
            </div>
            {pinnedNotices.length > 0 ? (
              <div className="pinned-grid">
                {pinnedNotices.map((notice) => (
                  <NoticeCard key={notice.id} notice={notice} onTogglePinned={togglePinned} featured />
                ))}
              </div>
            ) : (
              <div className="pinned-empty">
                <span className="empty-pin">⌑</span>
                <span>No pinned notices yet</span>
                <span>Pin up to 3 important updates to feature them here.</span>
              </div>
            )}
          </section>

          <section className="notices-section" id="notices">
            <div className="section-heading notice-list-heading">
              <div>
                <div className="section-title-row"><span className="section-symbol list-symbol">▤</span><h2>All notices</h2></div>
                <p className="section-subtitle">Expired notices are automatically hidden.</p>
              </div>
              <div className="filter-tabs" role="group" aria-label="Filter by audience">
                {audiences.map((audience) => (
                  <button
                    className={filter === audience ? 'filter-tab selected' : 'filter-tab'}
                    key={audience}
                    onClick={() => setFilter(audience)}
                    type="button"
                  >
                    {audience}
                  </button>
                ))}
              </div>
            </div>

            {isLoading ? (
              <div className="loading-state"><span className="spinner" /> Loading notices...</div>
            ) : visibleNotices.length > 0 ? (
              <div className="notice-list">
                {visibleNotices.map((notice) => (
                  <NoticeCard key={notice.id} notice={notice} onTogglePinned={togglePinned} />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-illustration"><span>▤</span><i>+</i></div>
                <h3>{filter === 'All' ? 'Your notice board is clear' : `No notices for ${filter.toLowerCase()} yet`}</h3>
                <p>{filter === 'All' ? 'Create your first notice to share an update with the campus.' : 'Try another audience filter or create a new notice.'}</p>
                {filter === 'All' && <button className="secondary-button" type="button" onClick={() => setIsModalOpen(true)}>Create your first notice</button>}
              </div>
            )}
          </section>
          <footer className="page-footer"><span>CampusHub</span><span>Communication center</span></footer>
        </div>
      </main>

      {isModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSaving) setIsModalOpen(false)
        }}>
          <section className="notice-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <div className="modal-header">
              <div>
                <span className="eyebrow"><span className="eyebrow-dot" /> NEW ANNOUNCEMENT</span>
                <h2 id="modal-title">Create a notice</h2>
                <p>Share an update with your campus community.</p>
              </div>
              <button className="modal-close" type="button" aria-label="Close dialog" disabled={isSaving} onClick={() => setIsModalOpen(false)}>×</button>
            </div>
            <form className="notice-form" onSubmit={createNotice}>
              {error && (
                <div className="alert alert-error modal-alert" role="alert">
                  <span>{error}</span>
                  <button type="button" aria-label="Dismiss error" onClick={() => setError('')}>×</button>
                </div>
              )}
              <label className="field-label" htmlFor="title">Notice title <span className="required">*</span></label>
              <input
                autoFocus
                id="title"
                maxLength={120}
                name="title"
                onChange={updateForm}
                placeholder="Give your notice a clear title"
                required
                value={form.title}
              />
              <div className="field-meta">{form.title.length}/120 characters</div>

              <label className="field-label" htmlFor="body">Message <span className="required">*</span></label>
              <textarea
                id="body"
                maxLength={2000}
                name="body"
                onChange={updateForm}
                placeholder="Write the details students and faculty need to know..."
                required
                rows={5}
                value={form.body}
              />
              <div className="field-meta">{form.body.length}/2000 characters</div>

              <div className="form-grid">
                <div>
                  <label className="field-label" htmlFor="audience">Audience</label>
                  <select id="audience" name="audience" onChange={updateForm} value={form.audience}>
                    {audiences.map((audience) => <option key={audience} value={audience}>{audience}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="publishedOn">Publish date</label>
                  <input id="publishedOn" name="publishedOn" onChange={updateForm} required type="date" value={form.publishedOn} />
                </div>
                <div>
                  <label className="field-label" htmlFor="expiration">Expiration date</label>
                  <input
                    id="expiration"
                    min={form.publishedOn ? nextDate(form.publishedOn) : undefined}
                    name="expiration"
                    onChange={updateForm}
                    type="date"
                    value={form.expiration}
                  />
                </div>
              </div>

              <label className="pin-option">
                <input checked={form.isPinned} name="isPinned" onChange={updateForm} type="checkbox" />
                <span className="custom-check" />
                <span className="pin-option-copy"><strong>Pin to dashboard</strong><small>Feature this notice for everyone on the dashboard. Up to 3 notices.</small></span>
              </label>

              <div className="modal-actions">
                <button className="cancel-button" disabled={isSaving} onClick={() => setIsModalOpen(false)} type="button">Cancel</button>
                <button className="primary-button" disabled={isSaving} type="submit">
                  {isSaving ? <><span className="button-spinner" /> Publishing...</> : <><span className="plus">+</span> Publish notice</>}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}

function NoticeCard({ notice, onTogglePinned, featured = false }) {
  return (
    <article className={featured ? 'notice-card featured-card' : 'notice-card'}>
      <div className="notice-card-top">
        <div className="notice-badges">
          <span className={`audience-badge audience-${notice.audience.toLowerCase()}`}>{notice.audience === 'All' ? 'Everyone' : notice.audience}</span>
          {notice.isPinned && <span className="pinned-badge"><span>⌑</span> Pinned</span>}
        </div>
        <button
          className={notice.isPinned ? 'pin-action is-pinned' : 'pin-action'}
          onClick={() => onTogglePinned(notice)}
          type="button"
        >
          <span>{notice.isPinned ? '⌑' : '+'}</span>
          {notice.isPinned ? 'Unpin' : 'Pin'}
        </button>
      </div>
      <h3>{notice.title}</h3>
      <p className="notice-body">{notice.body}</p>
      <div className="notice-card-footer">
        <span className="notice-date"><span>◷</span> Published {formatDate(notice.publishedOn)}</span>
        {notice.expiration && <span className="notice-expiration">Until {formatDate(notice.expiration)}</span>}
      </div>
    </article>
  )
}

export default App
