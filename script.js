/**
 * CareerPulse — Smart Job Application & Interview Tracker
 * Pure Vanilla JavaScript (LocalStorage-backed, zero dependencies)
 */

(function () {
  "use strict";

  const STORAGE_KEY = "careerpulse_tracker_v1";

  const STATUSES = [
    "Applied",
    "Shortlisted",
    "Interview Scheduled",
    "Selected",
    "Rejected"
  ];

  const STATUS_META = {
    Applied: {
      className: "status-applied",
      color: "#3b82f6",
      order: 1
    },
    Shortlisted: {
      className: "status-shortlisted",
      color: "#8b5cf6",
      order: 2
    },
    "Interview Scheduled": {
      className: "status-interview-scheduled",
      color: "#f59e0b",
      order: 3
    },
    Selected: {
      className: "status-selected",
      color: "#10b981",
      order: 4
    },
    Rejected: {
      className: "status-rejected",
      color: "#ef4444",
      order: 5
    }
  };

  const VIEW_META = {
    dashboard: {
      title: "Dashboard",
      subtitle: "Overview of your job search momentum"
    },
    applications: {
      title: "All Applications",
      subtitle: "Search, filter, update, and manage all submitted roles"
    },
    kanban: {
      title: "Kanban Board",
      subtitle: "Drag and drop applications across hiring pipeline stages"
    },
    interviews: {
      title: "Interview Schedule",
      subtitle: "Track upcoming dates, rounds, and preparation notes"
    },
    analytics: {
      title: "Analytics",
      subtitle: "Visual insights on pipeline distribution and monthly activity"
    },
    settings: {
      title: "Settings",
      subtitle: "Preferences, backups, and LocalStorage data management"
    }
  };

  const DEFAULT_SETTINGS = {
    userName: "Job Seeker",
    theme: "light",
    reminderDays: 7,
    defaultView: "dashboard"
  };

  // Runtime State
  let state = {
    initialized: true,
    applications: [],
    settings: { ...DEFAULT_SETTINGS }
  };

  let activeView = "dashboard";
  let activeInterviewTab = "upcoming";
  let draggedAppId = null;
  let currentDetailAppId = null;
  let pendingConfirmAction = null;
  let lastFocusedElement = null;

  const filters = {
    search: "",
    status: "all",
    location: "all",
    sort: "date-desc",
    kanbanSearch: ""
  };

  // =========================================================================
  // Utility & Date Helpers
  // =========================================================================

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "app_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeUrl(url) {
    const trimmed = String(url || "").trim();
    if (!trimmed) return "";
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
      return "";
    } catch {
      return "";
    }
  }

  function parseLocalDate(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [year, month, day] = dateStr.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  function toDateISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function todayISO() {
    return toDateISO(new Date());
  }

  function addDaysISO(daysOffset) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + daysOffset);
    return toDateISO(d);
  }

  function addMonthsISO(monthsOffset, targetDay) {
    const now = new Date();
    const targetMonthDate = new Date(now.getFullYear(), now.getMonth() + monthsOffset, 1);
    const maxDays = new Date(
      targetMonthDate.getFullYear(),
      targetMonthDate.getMonth() + 1,
      0
    ).getDate();
    targetMonthDate.setDate(Math.min(targetDay, maxDays));
    return toDateISO(targetMonthDate);
  }

  function formatDate(dateStr) {
    const date = parseLocalDate(dateStr);
    if (!date) return "—";
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function formatTime(timeStr) {
    if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return "";
    const [h, m] = timeStr.split(":").map(Number);
    const period = h >= 12 ? "PM" : "AM";
    const hour12 = h % 12 || 12;
    return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
  }

  function getDayDiffFromToday(dateStr) {
    const target = parseLocalDate(dateStr);
    if (!target) return null;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
  }

  function getInterviewUrgency(dateStr, reminderDays) {
    const diff = getDayDiffFromToday(dateStr);
    if (diff === null) {
      return { label: "Scheduled", badgeClass: "urgency-upcoming", isUrgent: false, isToday: false, isPast: false, dayDiff: 999 };
    }
    if (diff < 0) {
      const abs = Math.abs(diff);
      return {
        label: abs === 1 ? "Yesterday" : `${abs} days ago`,
        badgeClass: "urgency-past",
        isUrgent: false,
        isToday: false,
        isPast: true,
        dayDiff: diff
      };
    }
    if (diff === 0) {
      return { label: "Today", badgeClass: "urgency-today", isUrgent: true, isToday: true, isPast: false, dayDiff: 0 };
    }
    if (diff === 1) {
      return { label: "Tomorrow", badgeClass: "urgency-soon", isUrgent: true, isToday: false, isPast: false, dayDiff: 1 };
    }
    if (diff <= reminderDays) {
      return { label: `In ${diff} days`, badgeClass: "urgency-soon", isUrgent: true, isToday: false, isPast: false, dayDiff: diff };
    }
    return { label: `In ${diff} days`, badgeClass: "urgency-upcoming", isUrgent: false, isToday: false, isPast: false, dayDiff: diff };
  }

  function getInitials(text) {
    const clean = String(text || "").trim();
    if (!clean) return "CP";
    const words = clean.split(/\s+/);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function getTimeGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  }

  // =========================================================================
  // Sample Demo Data & LocalStorage Persistence
  // =========================================================================

  function createDemoApplications() {
    const now = Date.now();
    return [
      {
        id: generateId(),
        company: "Stripe",
        role: "Senior Frontend Engineer",
        location: "San Francisco, CA (Hybrid)",
        appliedDate: addDaysISO(-10),
        salary: "$175,000 - $205,000",
        link: "https://stripe.com/jobs",
        description: "Build accessible, high-precision financial dashboard interfaces and design systems used by millions of businesses.",
        notes: "Referred by former teammate. Highlighted payment checkout performance work.",
        status: "Interview Scheduled",
        interviewDate: addDaysISO(1),
        interviewTime: "14:00",
        interviewRound: "Technical Architecture",
        interviewNotes: "Focus on state management, web performance metrics, and accessible UI patterns. Prepare two Stripe UX improvements.",
        createdAt: new Date(now - 10 * 86400000).toISOString(),
        updatedAt: new Date(now - 1 * 86400000).toISOString()
      },
      {
        id: generateId(),
        company: "Linear",
        role: "Product Engineer",
        location: "Remote",
        appliedDate: addDaysISO(-6),
        salary: "$165,000 - $195,000",
        link: "https://linear.app/careers",
        description: "Craft ultra-fast, keyboard-first web experiences and client-side sync workflows.",
        notes: "Shared portfolio demo of keyboard-navigable Kanban workspace.",
        status: "Interview Scheduled",
        interviewDate: addDaysISO(4),
        interviewTime: "11:30",
        interviewRound: "Hiring Manager Chat",
        interviewNotes: "Discuss product craft, optimistic UI updates, and client-side rendering performance.",
        createdAt: new Date(now - 6 * 86400000).toISOString(),
        updatedAt: new Date(now - 2 * 86400000).toISOString()
      },
      {
        id: generateId(),
        company: "Vercel",
        role: "Developer Experience Engineer",
        location: "Remote",
        appliedDate: addDaysISO(-18),
        salary: "$160,000 - $185,000",
        link: "https://vercel.com/careers",
        description: "Improve frontend tooling, static deployment workflows, and developer onboarding journeys.",
        notes: "Completed final panel; awaiting formal written offer package.",
        status: "Selected",
        interviewDate: addDaysISO(-5),
        interviewTime: "15:00",
        interviewRound: "Final Panel",
        interviewNotes: "Panel went very well; discussed static edge caching and zero-config DX.",
        createdAt: new Date(now - 18 * 86400000).toISOString(),
        updatedAt: new Date(now - 1 * 86400000).toISOString()
      },
      {
        id: generateId(),
        company: "Figma",
        role: "UI Systems Engineer",
        location: "New York, NY",
        appliedDate: addDaysISO(-4),
        salary: "$170,000 - $200,000",
        link: "https://www.figma.com/careers",
        description: "Design and implement core UI primitives and responsive layout tooling.",
        notes: "Recruiter confirmed shortlist review with engineering lead.",
        status: "Shortlisted",
        interviewDate: "",
        interviewTime: "",
        interviewRound: "",
        interviewNotes: "",
        createdAt: new Date(now - 4 * 86400000).toISOString(),
        updatedAt: new Date(now - 2 * 86400000).toISOString()
      },
      {
        id: generateId(),
        company: "Notion",
        role: "Full Stack Product Engineer",
        location: "San Francisco, CA (Hybrid)",
        appliedDate: addDaysISO(-2),
        salary: "$160,000 - $190,000",
        link: "https://www.notion.so/careers",
        description: "Work on collaborative workspace blocks, search, and offline-capable browser experiences.",
        notes: "Submitted tailored cover note covering LocalStorage sync and rich text ergonomics.",
        status: "Applied",
        interviewDate: "",
        interviewTime: "",
        interviewRound: "",
        interviewNotes: "",
        createdAt: new Date(now - 2 * 86400000).toISOString(),
        updatedAt: new Date(now - 2 * 86400000).toISOString()
      },
      {
        id: generateId(),
        company: "Datadog",
        role: "Frontend Visualization Engineer",
        location: "New York, NY",
        appliedDate: addMonthsISO(-1, 14),
        salary: "$155,000 - $180,000",
        link: "https://careers.datadoghq.com",
        description: "Build real-time SVG and canvas telemetry charts for observability dashboards.",
        notes: "Passed initial screening; preparing live coding exercise.",
        status: "Interview Scheduled",
        interviewDate: addDaysISO(0),
        interviewTime: "16:30",
        interviewRound: "Live Coding & SVG Charts",
        interviewNotes: "Review responsive chart scaling, debounce patterns, and DOM rendering budgets.",
        createdAt: new Date(now - 28 * 86400000).toISOString(),
        updatedAt: new Date(now - 1 * 86400000).toISOString()
      },
      {
        id: generateId(),
        company: "Atlassian",
        role: "Software Engineer, Frontend",
        location: "Austin, TX",
        appliedDate: addMonthsISO(-2, 19),
        salary: "$145,000 - $168,000",
        link: "https://www.atlassian.com/company/careers",
        description: "Collaborate on agile project boards and enterprise workflow automation.",
        notes: "Role filled internally after round 2.",
        status: "Rejected",
        interviewDate: "",
        interviewTime: "",
        interviewRound: "",
        interviewNotes: "",
        createdAt: new Date(now - 55 * 86400000).toISOString(),
        updatedAt: new Date(now - 35 * 86400000).toISOString()
      },
      {
        id: generateId(),
        company: "Shopify",
        role: "Senior Web Engineer",
        location: "Remote",
        appliedDate: addMonthsISO(-3, 11),
        salary: "$150,000 - $175,000",
        link: "https://www.shopify.com/careers",
        description: "Develop high-conversion merchant admin analytics and storefront tools.",
        notes: "Shortlisted for Merchant Admin team; waiting for Q1 scheduling window.",
        status: "Shortlisted",
        interviewDate: "",
        interviewTime: "",
        interviewRound: "",
        interviewNotes: "",
        createdAt: new Date(now - 85 * 86400000).toISOString(),
        updatedAt: new Date(now - 20 * 86400000).toISOString()
      },
      {
        id: generateId(),
        company: "Cloudflare",
        role: "Systems UI Engineer",
        location: "Austin, TX",
        appliedDate: addMonthsISO(-4, 22),
        salary: "$150,000 - $172,000",
        link: "https://www.cloudflare.com/careers",
        description: "Build control plane dashboards for edge workers and network analytics.",
        notes: "Good experience practicing distributed systems UI questions.",
        status: "Rejected",
        interviewDate: "",
        interviewTime: "",
        interviewRound: "",
        interviewNotes: "",
        createdAt: new Date(now - 115 * 86400000).toISOString(),
        updatedAt: new Date(now - 90 * 86400000).toISOString()
      }
    ];
  }

  function normalizeApplication(raw) {
    if (!raw || typeof raw !== "object") return null;
    const company = String(raw.company || "").trim();
    const role = String(raw.role || "").trim();
    if (!company || !role) return null;

    const status = STATUSES.includes(raw.status) ? raw.status : "Applied";
    const appliedDate = parseLocalDate(raw.appliedDate) ? raw.appliedDate : todayISO();
    const interviewDate = parseLocalDate(raw.interviewDate) ? raw.interviewDate : "";
    const interviewTime = /^\d{2}:\d{2}$/.test(String(raw.interviewTime || ""))
      ? String(raw.interviewTime)
      : "";

    return {
      id: raw.id ? String(raw.id) : generateId(),
      company,
      role,
      location: String(raw.location || "Remote").trim() || "Remote",
      appliedDate,
      salary: String(raw.salary || "").trim(),
      link: sanitizeUrl(raw.link),
      description: String(raw.description || "").trim(),
      notes: String(raw.notes || "").trim(),
      status,
      interviewDate,
      interviewTime,
      interviewRound: String(raw.interviewRound || "").trim(),
      interviewNotes: String(raw.interviewNotes || "").trim(),
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || new Date().toISOString()
    };
  }

  function normalizeSettings(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const validViews = Object.keys(VIEW_META);
    return {
      userName: String(s.userName || DEFAULT_SETTINGS.userName).trim() || DEFAULT_SETTINGS.userName,
      theme: s.theme === "dark" ? "dark" : "light",
      reminderDays: [3, 7, 14].includes(Number(s.reminderDays)) ? Number(s.reminderDays) : 7,
      defaultView: validViews.includes(s.defaultView) ? s.defaultView : "dashboard"
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        state = {
          initialized: true,
          applications: createDemoApplications(),
          settings: { ...DEFAULT_SETTINGS }
        };
        saveState();
        return;
      }

      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const apps = Array.isArray(parsed.applications)
          ? parsed.applications.map(normalizeApplication).filter(Boolean)
          : [];
        state = {
          initialized: true,
          applications: apps,
          settings: normalizeSettings(parsed.settings)
        };
        return;
      }
    } catch (err) {
      console.error("Failed to load state from LocalStorage:", err);
    }

    state = {
      initialized: true,
      applications: createDemoApplications(),
      settings: { ...DEFAULT_SETTINGS }
    };
    saveState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error("Failed to save state to LocalStorage:", err);
      showToast("Unable to save changes to browser LocalStorage.", "danger");
    }
  }

  // =========================================================================
  // Theme & Navigation
  // =========================================================================

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    const select = document.getElementById("settings-theme-select");
    if (select) select.value = resolved;
  }

  function toggleTheme() {
    const next = state.settings.theme === "dark" ? "light" : "dark";
    state.settings.theme = next;
    applyTheme(next);
    saveState();
    showToast(`Switched to ${next === "dark" ? "Dark" : "Light"} theme.`, "info");
  }

  function switchView(viewName) {
    if (!VIEW_META[viewName]) viewName = "dashboard";
    activeView = viewName;

    document.querySelectorAll(".view-section").forEach((section) => {
      const isMatch = section.dataset.view === viewName;
      section.hidden = !isMatch;
      section.classList.toggle("active", isMatch);
    });

    document.querySelectorAll(".sidebar-nav .nav-item").forEach((btn) => {
      const isMatch = btn.dataset.view === viewName;
      btn.classList.toggle("active", isMatch);
      if (isMatch) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });

    const meta = VIEW_META[viewName];
    document.getElementById("topbar-title").textContent = meta.title;
    document.getElementById("topbar-subtitle").textContent = meta.subtitle;

    closeMobileSidebar();
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openMobileSidebar() {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    const menuBtn = document.getElementById("mobile-menu-btn");
    sidebar.classList.add("is-open");
    backdrop.hidden = false;
    menuBtn.setAttribute("aria-expanded", "true");
  }

  function closeMobileSidebar() {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    const menuBtn = document.getElementById("mobile-menu-btn");
    sidebar.classList.remove("is-open");
    backdrop.hidden = true;
    menuBtn.setAttribute("aria-expanded", "false");
  }

  // =========================================================================
  // Toast Notifications
  // =========================================================================

  function showToast(message, variant = "success") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast toast-${variant}`;
    toast.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button class="icon-btn" type="button" aria-label="Dismiss notification">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
        </svg>
      </button>
    `;

    const dismiss = () => {
      if (toast.parentNode) toast.remove();
    };

    toast.querySelector("button").addEventListener("click", dismiss);
    container.appendChild(toast);
    setTimeout(dismiss, 3600);
  }

  // =========================================================================
  // Metrics & Data Queries
  // =========================================================================

  function computeMetrics() {
    const apps = state.applications;
    const total = apps.length;
    const counts = {
      Applied: 0,
      Shortlisted: 0,
      "Interview Scheduled": 0,
      Selected: 0,
      Rejected: 0
    };

    apps.forEach((app) => {
      if (Object.prototype.hasOwnProperty.call(counts, app.status)) {
        counts[app.status] += 1;
      }
    });

    const inProgress = counts.Applied + counts.Shortlisted + counts["Interview Scheduled"];
    const scheduledInterviews = apps.filter((a) => Boolean(a.interviewDate));
    const upcomingInterviews = scheduledInterviews
      .filter((a) => {
        const diff = getDayDiffFromToday(a.interviewDate);
        return diff !== null && diff >= 0;
      })
      .sort(compareInterviewDatesAsc);

    const pastInterviews = scheduledInterviews
      .filter((a) => {
        const diff = getDayDiffFromToday(a.interviewDate);
        return diff !== null && diff < 0;
      })
      .sort(compareInterviewDatesDesc);

    const advanced = counts.Shortlisted + counts["Interview Scheduled"] + counts.Selected;
    const reachedInterview = counts["Interview Scheduled"] + counts.Selected;

    return {
      total,
      counts,
      inProgress,
      scheduledCount: scheduledInterviews.length,
      upcomingInterviews,
      pastInterviews,
      allInterviews: [...upcomingInterviews, ...pastInterviews],
      advancementRate: total ? Math.round((advanced / total) * 100) : 0,
      interviewRate: total ? Math.round((reachedInterview / total) * 100) : 0,
      offerRate: total ? Math.round((counts.Selected / total) * 100) : 0
    };
  }

  function compareInterviewDatesAsc(a, b) {
    const keyA = `${a.interviewDate}T${a.interviewTime || "23:59"}`;
    const keyB = `${b.interviewDate}T${b.interviewTime || "23:59"}`;
    return keyA.localeCompare(keyB);
  }

  function compareInterviewDatesDesc(a, b) {
    const keyA = `${a.interviewDate}T${a.interviewTime || "00:00"}`;
    const keyB = `${b.interviewDate}T${b.interviewTime || "00:00"}`;
    return keyB.localeCompare(keyA);
  }

  function getStatusBadgeHtml(status) {
    const meta = STATUS_META[status] || STATUS_META.Applied;
    return `<span class="status-badge ${meta.className}">${escapeHtml(status)}</span>`;
  }

  function getStatusSelectHtml(app, extraClass = "inline-status-select") {
    const meta = STATUS_META[app.status] || STATUS_META.Applied;
    const options = STATUSES.map(
      (st) =>
        `<option value="${escapeHtml(st)}"${app.status === st ? " selected" : ""}>${escapeHtml(st)}</option>`
    ).join("");
    return `<select class="${extraClass} ${meta.className}" data-action="quick-status" data-id="${escapeHtml(app.id)}" aria-label="Change status for ${escapeHtml(app.company)}">${options}</select>`;
  }

  // =========================================================================
  // Sidebar & Global Chrome Rendering
  // =========================================================================

  function renderGlobalChrome(metrics) {
    document.getElementById("nav-count-applications").textContent = String(metrics.total);
    document.getElementById("nav-count-interviews").textContent = String(metrics.upcomingInterviews.length);

    const activeRate = metrics.total ? Math.round((metrics.inProgress / metrics.total) * 100) : 0;
    document.getElementById("sidebar-active-rate").textContent = `${activeRate}% active`;
    document.getElementById("sidebar-summary-text").textContent = `${metrics.inProgress} active · ${metrics.counts.Selected} selected`;
    document.getElementById("sidebar-progress-bar").style.width = `${activeRate}%`;

    const userName = state.settings.userName || DEFAULT_SETTINGS.userName;
    document.getElementById("sidebar-user-name").textContent = userName;
    document.getElementById("sidebar-user-avatar").textContent = getInitials(userName);
  }

  // =========================================================================
  // 1. Dashboard View Renderer
  // =========================================================================

  function renderDashboard(metrics) {
    const userName = state.settings.userName || "there";
    document.getElementById("dashboard-greeting").textContent = `${getTimeGreeting()}, ${userName}!`;

    const urgentCount = metrics.upcomingInterviews.filter(
      (app) => getInterviewUrgency(app.interviewDate, state.settings.reminderDays).isUrgent
    ).length;

    const summaryLine =
      metrics.total === 0
        ? "Add your first job application to unlock live pipeline metrics and interview reminders."
        : urgentCount > 0
        ? `You have ${urgentCount} upcoming interview${urgentCount > 1 ? "s" : ""} within the next ${state.settings.reminderDays} days and ${metrics.inProgress} active applications.`
        : `You are actively tracking ${metrics.inProgress} in-progress applications across ${metrics.total} total submissions.`;
    document.getElementById("dashboard-summary-line").textContent = summaryLine;

    // 5 KPI Cards
    document.getElementById("kpi-total").textContent = String(metrics.total);
    document.getElementById("kpi-in-progress").textContent = String(metrics.inProgress);
    document.getElementById("kpi-interviews").textContent = String(metrics.counts["Interview Scheduled"]);
    document.getElementById("kpi-interviews-sub").textContent =
      metrics.upcomingInterviews.length > 0
        ? `${metrics.upcomingInterviews.length} dated upcoming`
        : "Active interview stages";
    document.getElementById("kpi-selected").textContent = String(metrics.counts.Selected);
    document.getElementById("kpi-rejected").textContent = String(metrics.counts.Rejected);

    // Recently Added Applications (top 5)
    const recentContainer = document.getElementById("dashboard-recent-list");
    if (state.applications.length === 0) {
      recentContainer.innerHTML = `
        <div class="empty-state-compact">
          <p>No applications recorded yet.</p>
          <button class="btn btn-primary btn-sm" type="button" data-action="open-add-modal">+ Add Application</button>
        </div>
      `;
    } else {
      const recentApps = [...state.applications]
        .sort((a, b) => {
          const dateDiff = (b.appliedDate || "").localeCompare(a.appliedDate || "");
          if (dateDiff !== 0) return dateDiff;
          return (b.createdAt || "").localeCompare(a.createdAt || "");
        })
        .slice(0, 5);

      recentContainer.innerHTML = recentApps
        .map(
          (app) => `
            <button class="recent-item" type="button" data-action="view-detail" data-id="${escapeHtml(app.id)}">
              <div class="recent-item-left">
                <div class="company-avatar" aria-hidden="true">${escapeHtml(getInitials(app.company))}</div>
                <div class="recent-item-info">
                  <div class="recent-company">${escapeHtml(app.company)}</div>
                  <div class="recent-meta">${escapeHtml(app.role)} · ${escapeHtml(app.location)}</div>
                </div>
              </div>
              <div class="recent-item-right">
                ${getStatusBadgeHtml(app.status)}
                <span class="recent-date">${escapeHtml(formatDate(app.appliedDate))}</span>
              </div>
            </button>
          `
        )
        .join("");
    }

    // Application Statistics Panel
    const statsPanel = document.getElementById("dashboard-stats-panel");
    const stackedSegments = STATUSES.map((status) => {
      const count = metrics.counts[status];
      const pct = metrics.total ? (count / metrics.total) * 100 : 0;
      if (pct <= 0) return "";
      return `<div class="stacked-seg" style="width: ${pct.toFixed(2)}%; background: ${STATUS_META[status].color};" title="${escapeHtml(status)}: ${count}"></div>`;
    }).join("");

    const legendRows = STATUSES.map((status) => {
      const count = metrics.counts[status];
      const pct = metrics.total ? Math.round((count / metrics.total) * 100) : 0;
      return `
        <div class="stats-legend-row">
          <div class="stats-legend-label">
            <span class="color-dot" style="background: ${STATUS_META[status].color}"></span>
            <span>${escapeHtml(status)}</span>
          </div>
          <div class="stats-legend-val">${count} <span>(${pct}%)</span></div>
        </div>
      `;
    }).join("");

    statsPanel.innerHTML = `
      <div class="stats-stacked-bar" aria-label="Status proportion bar">${stackedSegments}</div>
      <div class="stats-legend-list">${legendRows}</div>
      <div class="stats-footer-rates">
        <div class="rate-box">
          <span>Advancement Rate</span>
          <strong>${metrics.advancementRate}%</strong>
        </div>
        <div class="rate-box">
          <span>Offer Rate</span>
          <strong>${metrics.offerRate}%</strong>
        </div>
      </div>
    `;

    // Upcoming Interviews Preview
    const upcomingContainer = document.getElementById("dashboard-upcoming-interviews");
    if (metrics.upcomingInterviews.length === 0) {
      upcomingContainer.innerHTML = `
        <div class="empty-state-compact">
          No upcoming interviews scheduled yet.
        </div>
      `;
    } else {
      upcomingContainer.innerHTML = metrics.upcomingInterviews
        .slice(0, 3)
        .map((app) => {
          const urgency = getInterviewUrgency(app.interviewDate, state.settings.reminderDays);
          const timePart = app.interviewTime ? ` · ${formatTime(app.interviewTime)}` : "";
          const roundPart = app.interviewRound ? ` (${escapeHtml(app.interviewRound)})` : "";
          return `
            <div class="upcoming-preview-item ${urgency.isUrgent ? "is-urgent" : ""}">
              <div>
                <div class="upcoming-preview-title">${escapeHtml(app.company)} — ${escapeHtml(app.role)}</div>
                <div class="upcoming-preview-sub">${escapeHtml(formatDate(app.interviewDate))}${escapeHtml(timePart)}${roundPart}</div>
              </div>
              <span class="urgency-pill ${urgency.badgeClass}">${escapeHtml(urgency.label)}</span>
            </div>
          `;
        })
        .join("");
    }
  }

  // =========================================================================
  // 2. All Applications View Renderer
  // =========================================================================

  function populateLocationFilter() {
    const select = document.getElementById("app-location-filter");
    const uniqueLocations = Array.from(
      new Set(state.applications.map((a) => a.location).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    const previous = filters.location;
    select.innerHTML = `<option value="all">All Locations</option>`;
    uniqueLocations.forEach((loc) => {
      const opt = document.createElement("option");
      opt.value = loc;
      opt.textContent = loc;
      select.appendChild(opt);
    });

    if (previous !== "all" && uniqueLocations.includes(previous)) {
      select.value = previous;
    } else {
      filters.location = "all";
      select.value = "all";
    }
  }

  function getFilteredApplications() {
    const query = filters.search.trim().toLowerCase();

    const filtered = state.applications.filter((app) => {
      if (query) {
        const matchCompany = app.company.toLowerCase().includes(query);
        const matchRole = app.role.toLowerCase().includes(query);
        if (!matchCompany && !matchRole) return false;
      }

      if (filters.status === "in-progress") {
        if (!["Applied", "Shortlisted", "Interview Scheduled"].includes(app.status)) {
          return false;
        }
      } else if (filters.status !== "all" && app.status !== filters.status) {
        return false;
      }

      if (filters.location !== "all" && app.location !== filters.location) {
        return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      switch (filters.sort) {
        case "date-asc":
          return (a.appliedDate || "").localeCompare(b.appliedDate || "");
        case "company-asc":
          return a.company.localeCompare(b.company);
        case "status-order": {
          const orderA = STATUS_META[a.status]?.order || 99;
          const orderB = STATUS_META[b.status]?.order || 99;
          if (orderA !== orderB) return orderA - orderB;
          return (b.appliedDate || "").localeCompare(a.appliedDate || "");
        }
        case "date-desc":
        default: {
          const dateCompare = (b.appliedDate || "").localeCompare(a.appliedDate || "");
          if (dateCompare !== 0) return dateCompare;
          return (b.createdAt || "").localeCompare(a.createdAt || "");
        }
      }
    });

    return filtered;
  }

  function renderApplications() {
    populateLocationFilter();
    const filtered = getFilteredApplications();
    const tbody = document.getElementById("applications-tbody");
    const tableWrap = document.getElementById("applications-table-wrap");
    const emptyState = document.getElementById("applications-empty-state");
    const emptyTitle = document.getElementById("applications-empty-title");
    const emptyDesc = document.getElementById("applications-empty-desc");
    const emptyAddBtn = document.getElementById("empty-add-app-btn");
    const emptyClearBtn = document.getElementById("empty-clear-filters-btn");

    const total = state.applications.length;
    document.getElementById("app-results-count").textContent =
      filtered.length === total
        ? `Showing ${total} application${total === 1 ? "" : "s"}`
        : `Showing ${filtered.length} of ${total} applications`;

    if (filtered.length === 0) {
      tbody.innerHTML = "";
      tableWrap.hidden = true;
      emptyState.hidden = false;

      if (total === 0) {
        emptyTitle.textContent = "No job applications yet";
        emptyDesc.textContent = "Start tracking your applications to see statuses, upcoming interviews, and analytics.";
        emptyAddBtn.hidden = false;
        emptyClearBtn.hidden = true;
      } else {
        emptyTitle.textContent = "No applications match your filters";
        emptyDesc.textContent = "Try adjusting your search keywords, status filter, or selected location.";
        emptyAddBtn.hidden = true;
        emptyClearBtn.hidden = false;
      }
      return;
    }

    tableWrap.hidden = false;
    emptyState.hidden = true;

    tbody.innerHTML = filtered
      .map((app) => {
        const linkHtml = app.link
          ? `<a class="external-link-icon" href="${escapeHtml(app.link)}" target="_blank" rel="noopener noreferrer" title="Open job posting" aria-label="Open job posting for ${escapeHtml(app.company)}">
               <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                 <path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
               </svg>
             </a>`
          : "";

        let interviewCell = `<span class="text-muted">Not scheduled</span>`;
        if (app.interviewDate) {
          const urgency = getInterviewUrgency(app.interviewDate, state.settings.reminderDays);
          const timePart = app.interviewTime ? ` · ${formatTime(app.interviewTime)}` : "";
          interviewCell = `<span class="interview-cell-pill ${urgency.isUrgent ? "is-soon" : ""}">${escapeHtml(formatDate(app.interviewDate))}${escapeHtml(timePart)}</span>`;
        }

        return `
          <tr>
            <td data-label="Company & Role">
              <div class="table-company-cell">
                <div class="company-avatar" aria-hidden="true">${escapeHtml(getInitials(app.company))}</div>
                <div>
                  <div class="table-company-title">
                    <button class="table-company-btn" type="button" data-action="view-detail" data-id="${escapeHtml(app.id)}">${escapeHtml(app.company)}</button>
                    ${linkHtml}
                  </div>
                  <div class="table-role-sub">${escapeHtml(app.role)}</div>
                </div>
              </div>
            </td>
            <td data-label="Location">${escapeHtml(app.location)}</td>
            <td data-label="Applied Date">${escapeHtml(formatDate(app.appliedDate))}</td>
            <td data-label="Salary">${app.salary ? escapeHtml(app.salary) : `<span class="text-muted">—</span>`}</td>
            <td data-label="Status">${getStatusSelectHtml(app)}</td>
            <td data-label="Interview">${interviewCell}</td>
            <td data-label="Actions" class="col-actions">
              <div class="row-actions">
                <button class="icon-btn" type="button" data-action="view-detail" data-id="${escapeHtml(app.id)}" title="View details" aria-label="View ${escapeHtml(app.company)} details">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>
                  </svg>
                </button>
                <button class="icon-btn" type="button" data-action="edit-app" data-id="${escapeHtml(app.id)}" title="Edit application" aria-label="Edit ${escapeHtml(app.company)}">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
                  </svg>
                </button>
                <button class="icon-btn icon-btn-danger" type="button" data-action="delete-app" data-id="${escapeHtml(app.id)}" title="Delete application" aria-label="Delete ${escapeHtml(app.company)}">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                  </svg>
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // =========================================================================
  // 3. Kanban Board Renderer
  // =========================================================================

  function renderKanban() {
    const board = document.getElementById("kanban-board");
    const query = filters.kanbanSearch.trim().toLowerCase();

    const visibleApps = state.applications.filter((app) => {
      if (!query) return true;
      return (
        app.company.toLowerCase().includes(query) ||
        app.role.toLowerCase().includes(query) ||
        app.location.toLowerCase().includes(query)
      );
    });

    board.innerHTML = STATUSES.map((status) => {
      const colApps = visibleApps
        .filter((app) => app.status === status)
        .sort((a, b) => (b.appliedDate || "").localeCompare(a.appliedDate || ""));
      const color = STATUS_META[status].color;

      const cardsHtml =
        colApps.length === 0
          ? `<div class="kanban-empty-col">Drop applications here</div>`
          : colApps
              .map((app) => {
                const interviewTag = app.interviewDate
                  ? `<span class="kanban-tag">Interview: ${escapeHtml(formatDate(app.interviewDate))}</span>`
                  : "";
                const salaryTag = app.salary
                  ? `<span class="kanban-tag">${escapeHtml(app.salary)}</span>`
                  : "";
                const notePreview = app.notes
                  ? `<div class="kanban-note-preview">${escapeHtml(app.notes)}</div>`
                  : "";

                return `
                  <article class="kanban-card" draggable="true" data-id="${escapeHtml(app.id)}" data-status="${escapeHtml(app.status)}">
                    <div class="kanban-card-top">
                      <div>
                        <div class="kanban-company">${escapeHtml(app.company)}</div>
                        <div class="kanban-role">${escapeHtml(app.role)}</div>
                      </div>
                      <button class="icon-btn" type="button" data-action="view-detail" data-id="${escapeHtml(app.id)}" title="Open details" aria-label="Open details for ${escapeHtml(app.company)}">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
                        </svg>
                      </button>
                    </div>
                    <div class="kanban-meta-row">
                      <span class="kanban-tag">${escapeHtml(app.location)}</span>
                      <span class="kanban-tag">${escapeHtml(formatDate(app.appliedDate))}</span>
                      ${salaryTag}
                      ${interviewTag}
                    </div>
                    ${notePreview}
                    <div class="kanban-card-footer">
                      ${getStatusSelectHtml(app, "kanban-move-select")}
                    </div>
                  </article>
                `;
              })
              .join("");

      return `
        <div class="kanban-column" data-status="${escapeHtml(status)}">
          <div class="kanban-col-header">
            <div class="kanban-col-title-wrap">
              <span class="color-dot" style="background: ${color}"></span>
              <span>${escapeHtml(status)}</span>
            </div>
            <div class="kanban-col-actions">
              <span class="kanban-count">${colApps.length}</span>
              <button class="icon-btn" type="button" data-action="add-in-status" data-status="${escapeHtml(status)}" title="Add to ${escapeHtml(status)}" aria-label="Add application to ${escapeHtml(status)}">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5 12h14"/><path d="M12 5v14"/>
                </svg>
              </button>
            </div>
          </div>
          <div class="kanban-cards" data-drop-status="${escapeHtml(status)}">
            ${cardsHtml}
          </div>
        </div>
      `;
    }).join("");
  }

  // =========================================================================
  // 4. Interview Schedule View Renderer
  // =========================================================================

  function renderInterviews(metrics) {
    document.getElementById("tab-count-upcoming").textContent = String(metrics.upcomingInterviews.length);
    document.getElementById("tab-count-past").textContent = String(metrics.pastInterviews.length);
    document.getElementById("tab-count-all").textContent = String(metrics.allInterviews.length);

    document.querySelectorAll(".interview-tabs .tab-btn").forEach((btn) => {
      const isMatch = btn.dataset.interviewTab === activeInterviewTab;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });

    const urgentList = metrics.upcomingInterviews.filter(
      (app) => getInterviewUrgency(app.interviewDate, state.settings.reminderDays).isUrgent
    );

    const banner = document.getElementById("interview-highlight-banner");
    if (urgentList.length > 0 && activeInterviewTab !== "past") {
      const next = urgentList[0];
      const urgency = getInterviewUrgency(next.interviewDate, state.settings.reminderDays);
      document.getElementById("interview-highlight-text").textContent =
        `${urgentList.length} upcoming interview${urgentList.length > 1 ? "s" : ""} highlighted within ${state.settings.reminderDays} days — Next up: ${next.company} (${next.role}) ${urgency.label}${next.interviewTime ? " at " + formatTime(next.interviewTime) : ""}.`;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }

    const sourceList =
      activeInterviewTab === "upcoming"
        ? metrics.upcomingInterviews
        : activeInterviewTab === "past"
        ? metrics.pastInterviews
        : metrics.allInterviews;

    const grid = document.getElementById("interviews-list");
    const emptyState = document.getElementById("interviews-empty-state");
    const emptyTitle = document.getElementById("interviews-empty-title");
    const emptyDesc = document.getElementById("interviews-empty-desc");

    if (sourceList.length === 0) {
      grid.innerHTML = "";
      emptyState.hidden = false;
      if (activeInterviewTab === "past") {
        emptyTitle.textContent = "No past interviews recorded";
        emptyDesc.textContent = "Completed interview dates appear here once their scheduled day passes.";
      } else {
        emptyTitle.textContent = "No upcoming interviews scheduled";
        emptyDesc.textContent = "Add an interview date, time, and preparation notes to track your upcoming rounds.";
      }
      return;
    }

    emptyState.hidden = true;

    grid.innerHTML = sourceList
      .map((app) => {
        const urgency = getInterviewUrgency(app.interviewDate, state.settings.reminderDays);
        const cardHighlightClass = urgency.isToday
          ? "is-today"
          : urgency.isUrgent
          ? "is-soon"
          : "";
        const timeStr = app.interviewTime ? formatTime(app.interviewTime) : "Time TBD";
        const roundBadge = app.interviewRound
          ? `<span class="interview-round-badge">${escapeHtml(app.interviewRound)}</span>`
          : "";
        const notesHtml = app.interviewNotes
          ? `<div class="interview-notes-box">${escapeHtml(app.interviewNotes)}</div>`
          : `<div class="text-muted" style="font-size: 0.82rem;">No interview notes added yet.</div>`;

        return `
          <article class="interview-card ${cardHighlightClass}">
            <div class="interview-card-header">
              <div class="interview-company-wrap">
                <div class="company-avatar" aria-hidden="true">${escapeHtml(getInitials(app.company))}</div>
                <div>
                  <h3 class="interview-company">${escapeHtml(app.company)}</h3>
                  <p class="interview-role">${escapeHtml(app.role)} · ${escapeHtml(app.location)}</p>
                </div>
              </div>
              <span class="urgency-pill ${urgency.badgeClass}">${escapeHtml(urgency.label)}</span>
            </div>

            <div class="interview-datetime-box">
              <div class="interview-datetime-main">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>
                </svg>
                <span>${escapeHtml(formatDate(app.interviewDate))} · ${escapeHtml(timeStr)}</span>
              </div>
              ${roundBadge}
            </div>

            ${notesHtml}

            <div class="interview-card-footer">
              ${getStatusSelectHtml(app)}
              <div class="row-actions">
                <button class="btn btn-secondary btn-sm" type="button" data-action="edit-interview" data-id="${escapeHtml(app.id)}">Edit Notes / Time</button>
                <button class="icon-btn" type="button" data-action="view-detail" data-id="${escapeHtml(app.id)}" title="View full application" aria-label="View full application for ${escapeHtml(app.company)}">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>
                  </svg>
                </button>
                <button class="icon-btn icon-btn-danger" type="button" data-action="remove-interview" data-id="${escapeHtml(app.id)}" title="Remove interview schedule" aria-label="Remove interview schedule for ${escapeHtml(app.company)}">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
                  </svg>
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // =========================================================================
  // 5. Analytics View Renderer (Pure Vanilla JS + SVG Charts)
  // =========================================================================

  function renderAnalytics(metrics) {
    document.getElementById("analytics-total").textContent = String(metrics.total);
    document.getElementById("analytics-advancement-rate").textContent = `${metrics.advancementRate}%`;
    document.getElementById("analytics-interview-rate").textContent = `${metrics.interviewRate}%`;
    document.getElementById("analytics-offer-rate").textContent = `${metrics.offerRate}%`;

    const emptyState = document.getElementById("analytics-empty-state");
    const chartsWrap = document.getElementById("analytics-charts-wrapper");

    if (metrics.total === 0) {
      emptyState.hidden = false;
      chartsWrap.hidden = true;
      return;
    }

    emptyState.hidden = true;
    chartsWrap.hidden = false;

    renderDonutChart(metrics);
    renderStatusBars(metrics);
    renderMonthlyActivityChart();
    renderLocationAnalytics();
  }

  function renderDonutChart(metrics) {
    const container = document.getElementById("analytics-donut-container");
    const radius = 74;
    const circumference = 2 * Math.PI * radius;
    let cumulativeFraction = 0;

    const circles = STATUSES.map((status) => {
      const count = metrics.counts[status];
      if (count === 0) return "";
      const fraction = count / metrics.total;
      const dashLength = fraction * circumference;
      const dashOffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;

      return `
        <circle
          class="donut-segment"
          cx="105"
          cy="105"
          r="${radius}"
          fill="transparent"
          stroke="${STATUS_META[status].color}"
          stroke-width="28"
          stroke-dasharray="${dashLength.toFixed(2)} ${circumference.toFixed(2)}"
          stroke-dashoffset="${dashOffset.toFixed(2)}"
          data-status-label="${escapeHtml(status)}"
          data-status-count="${count}"
        >
          <title>${escapeHtml(status)}: ${count} (${Math.round(fraction * 100)}%)</title>
        </circle>
      `;
    }).join("");

    const legendItems = STATUSES.map((status) => {
      const count = metrics.counts[status];
      const pct = Math.round((count / metrics.total) * 100);
      return `
        <div class="donut-legend-item">
          <div class="stats-legend-label">
            <span class="color-dot" style="background: ${STATUS_META[status].color}"></span>
            <span>${escapeHtml(status)}</span>
          </div>
          <strong>${count} <span class="text-muted">(${pct}%)</span></strong>
        </div>
      `;
    }).join("");

    container.innerHTML = `
      <div class="donut-svg-wrap">
        <svg viewBox="0 0 210 210" width="210" height="210" style="transform: rotate(-90deg)" role="img" aria-label="Application status distribution donut chart">
          <circle cx="105" cy="105" r="${radius}" fill="transparent" stroke="var(--bg-subtle)" stroke-width="28"></circle>
          ${circles}
        </svg>
        <div class="donut-center-label">
          <span id="donut-center-val" class="donut-center-value">${metrics.total}</span>
          <span id="donut-center-cap" class="donut-center-caption">Total Apps</span>
        </div>
      </div>
      <div class="donut-legend">${legendItems}</div>
    `;

    const centerVal = document.getElementById("donut-center-val");
    const centerCap = document.getElementById("donut-center-cap");
    container.querySelectorAll(".donut-segment").forEach((seg) => {
      seg.addEventListener("mouseenter", () => {
        centerVal.textContent = seg.dataset.statusCount;
        centerCap.textContent = seg.dataset.statusLabel;
      });
      seg.addEventListener("mouseleave", () => {
        centerVal.textContent = String(metrics.total);
        centerCap.textContent = "Total Apps";
      });
    });
  }

  function renderStatusBars(metrics) {
    const container = document.getElementById("analytics-status-bars");
    container.innerHTML = STATUSES.map((status) => {
      const count = metrics.counts[status];
      const pct = metrics.total ? Math.round((count / metrics.total) * 100) : 0;
      const color = STATUS_META[status].color;
      return `
        <div class="status-bar-row">
          <div class="status-bar-header">
            <span class="stats-legend-label">
              <span class="color-dot" style="background: ${color}"></span>
              <strong>${escapeHtml(status)}</strong>
            </span>
            <span>${count} application${count === 1 ? "" : "s"} (${pct}%)</span>
          </div>
          <div class="status-bar-track">
            <div class="status-bar-fill" style="width: ${pct}%; background: ${color};"></div>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderMonthlyActivityChart() {
    const container = document.getElementById("analytics-monthly-chart");
    const now = new Date();
    const months = [];

    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
      months.push({ key, label, count: 0 });
    }

    const monthMap = new Map(months.map((m) => [m.key, m]));
    state.applications.forEach((app) => {
      if (!app.appliedDate) return;
      const key = app.appliedDate.slice(0, 7);
      if (monthMap.has(key)) {
        monthMap.get(key).count += 1;
      }
    });

    const maxCount = Math.max(...months.map((m) => m.count), 1);
    const peakMonth = months.reduce((best, cur) => (cur.count > best.count ? cur : best), months[0]);
    document.getElementById("analytics-monthly-peak").textContent =
      peakMonth.count > 0 ? `Peak: ${peakMonth.label} (${peakMonth.count})` : "Peak: —";

    const svgWidth = 680;
    const svgHeight = 240;
    const padLeft = 36;
    const padRight = 20;
    const padTop = 26;
    const padBottom = 38;
    const plotWidth = svgWidth - padLeft - padRight;
    const plotHeight = svgHeight - padTop - padBottom;
    const step = plotWidth / months.length;
    const barWidth = Math.min(54, step * 0.56);

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = padTop + plotHeight * (1 - ratio);
        const tickValue = Math.round(maxCount * ratio);
        return `
          <line x1="${padLeft}" y1="${y}" x2="${svgWidth - padRight}" y2="${y}" stroke="var(--border-color)" stroke-dasharray="4 4"/>
          <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="11">${tickValue}</text>
        `;
      })
      .join("");

    const bars = months
      .map((m, idx) => {
        const barH = (m.count / maxCount) * plotHeight;
        const x = padLeft + idx * step + (step - barWidth) / 2;
        const y = padTop + plotHeight - barH;
        const centerX = x + barWidth / 2;
        return `
          <g>
            <rect
              class="monthly-bar"
              x="${x.toFixed(1)}"
              y="${y.toFixed(1)}"
              width="${barWidth.toFixed(1)}"
              height="${Math.max(barH, 2).toFixed(1)}"
              rx="6"
              fill="${m.count > 0 ? "var(--primary)" : "var(--border-color)"}"
            >
              <title>${escapeHtml(m.label)}: ${m.count} application${m.count === 1 ? "" : "s"}</title>
            </rect>
            <text x="${centerX.toFixed(1)}" y="${Math.max(y - 8, 14).toFixed(1)}" text-anchor="middle" fill="var(--text-primary)" font-size="12" font-weight="700">${m.count}</text>
            <text x="${centerX.toFixed(1)}" y="${svgHeight - 12}" text-anchor="middle" fill="var(--text-muted)" font-size="12">${escapeHtml(m.label)}</text>
          </g>
        `;
      })
      .join("");

    container.innerHTML = `
      <svg class="monthly-svg" viewBox="0 0 ${svgWidth} ${svgHeight}" role="img" aria-label="Monthly job applications bar chart">
        ${gridLines}
        ${bars}
      </svg>
    `;
  }

  function renderLocationAnalytics() {
    const container = document.getElementById("analytics-locations-wrap");
    const counts = new Map();
    let withSalary = 0;
    let withLink = 0;

    state.applications.forEach((app) => {
      const loc = app.location || "Unspecified";
      counts.set(loc, (counts.get(loc) || 0) + 1);
      if (app.salary) withSalary += 1;
      if (app.link) withLink += 1;
    });

    const topLocations = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const maxLoc = topLocations[0] ? topLocations[0][1] : 1;
    const total = state.applications.length;
    const salaryPct = total ? Math.round((withSalary / total) * 100) : 0;

    const locationBarsHtml = topLocations
      .map(([loc, count]) => {
        const widthPct = Math.round((count / maxLoc) * 100);
        return `
          <div class="status-bar-row">
            <div class="status-bar-header">
              <span>${escapeHtml(loc)}</span>
              <strong>${count}</strong>
            </div>
            <div class="status-bar-track">
              <div class="status-bar-fill" style="width: ${widthPct}%; background: var(--primary);"></div>
            </div>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="location-bars">${locationBarsHtml}</div>
      <div class="salary-coverage-box">
        <h4>Compensation &amp; Link Coverage</h4>
        <div class="salary-coverage-stat">${salaryPct}%</div>
        <p class="card-subtitle">${withSalary} of ${total} applications include salary details, and ${withLink} include direct posting URLs.</p>
      </div>
    `;
  }

  // =========================================================================
  // 6. Settings View Renderer
  // =========================================================================

  function renderSettings(metrics) {
    document.getElementById("settings-user-name").value = state.settings.userName;
    document.getElementById("settings-theme-select").value = state.settings.theme;
    document.getElementById("settings-reminder-days").value = String(state.settings.reminderDays);
    document.getElementById("settings-default-view").value = state.settings.defaultView;

    document.getElementById("settings-record-count").textContent = String(metrics.total);
    document.getElementById("settings-interview-count").textContent = String(metrics.scheduledCount);

    let sizeKb = "0.0 KB";
    try {
      const stored = localStorage.getItem(STORAGE_KEY) || "";
      const bytes = new Blob([stored]).size;
      sizeKb = `${(bytes / 1024).toFixed(1)} KB`;
    } catch {
      sizeKb = "—";
    }
    document.getElementById("settings-storage-size").textContent = sizeKb;
  }

  // =========================================================================
  // Master Render Dispatch
  // =========================================================================

  function renderCurrentView() {
    const metrics = computeMetrics();
    renderGlobalChrome(metrics);

    switch (activeView) {
      case "dashboard":
        renderDashboard(metrics);
        break;
      case "applications":
        renderApplications();
        break;
      case "kanban":
        renderKanban();
        break;
      case "interviews":
        renderInterviews(metrics);
        break;
      case "analytics":
        renderAnalytics(metrics);
        break;
      case "settings":
        renderSettings(metrics);
        break;
    }
  }

  // =========================================================================
  // Modals: Open / Close / Focus Management
  // =========================================================================

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    lastFocusedElement = document.activeElement;
    modal.hidden = false;
    document.body.style.overflow = "hidden";

    const focusTarget = modal.querySelector("input:not([type='hidden']), select, textarea, button:not(.modal-close-btn)");
    if (focusTarget) {
      setTimeout(() => focusTarget.focus(), 20);
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal || modal.hidden) return;
    modal.hidden = true;

    const anyOpen = Array.from(document.querySelectorAll(".modal-overlay")).some((m) => !m.hidden);
    if (!anyOpen) {
      document.body.style.overflow = "";
    }

    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  }

  function clearFormErrors(formEl) {
    formEl.querySelectorAll(".field-error").forEach((el) => {
      el.textContent = "";
    });
    formEl.querySelectorAll(".is-invalid").forEach((el) => {
      el.classList.remove("is-invalid");
    });
  }

  function setFieldError(inputId, errorId, message) {
    const input = document.getElementById(inputId);
    const err = document.getElementById(errorId);
    if (input) input.classList.add("is-invalid");
    if (err) err.textContent = message;
  }

  // =========================================================================
  // Application Add / Edit Modal Logic
  // =========================================================================

  function openApplicationModal(appId = null, prefillStatus = "Applied") {
    const form = document.getElementById("application-form");
    clearFormErrors(form);
    form.reset();

    const titleEl = document.getElementById("application-modal-title");
    const submitBtn = document.getElementById("save-application-btn");

    if (appId) {
      const app = state.applications.find((a) => a.id === appId);
      if (!app) return;
      titleEl.textContent = "Edit Job Application";
      submitBtn.textContent = "Save Changes";

      document.getElementById("field-app-id").value = app.id;
      document.getElementById("field-company").value = app.company;
      document.getElementById("field-role").value = app.role;
      document.getElementById("field-location").value = app.location;
      document.getElementById("field-date").value = app.appliedDate;
      document.getElementById("field-status").value = app.status;
      document.getElementById("field-salary").value = app.salary;
      document.getElementById("field-link").value = app.link;
      document.getElementById("field-description").value = app.description;
      document.getElementById("field-notes").value = app.notes;
      document.getElementById("field-interview-date").value = app.interviewDate;
      document.getElementById("field-interview-time").value = app.interviewTime;
      document.getElementById("field-interview-round").value = app.interviewRound;
      document.getElementById("field-interview-notes").value = app.interviewNotes;
    } else {
      titleEl.textContent = "Add Job Application";
      submitBtn.textContent = "Add Application";
      document.getElementById("field-app-id").value = "";
      document.getElementById("field-date").value = todayISO();
      document.getElementById("field-status").value = STATUSES.includes(prefillStatus)
        ? prefillStatus
        : "Applied";
    }

    openModal("application-modal");
  }

  function handleApplicationSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    clearFormErrors(form);

    const id = document.getElementById("field-app-id").value.trim();
    const company = document.getElementById("field-company").value.trim();
    const role = document.getElementById("field-role").value.trim();
    const location = document.getElementById("field-location").value.trim();
    const appliedDate = document.getElementById("field-date").value.trim();
    const status = document.getElementById("field-status").value;
    const salary = document.getElementById("field-salary").value.trim();
    const rawLink = document.getElementById("field-link").value.trim();
    const description = document.getElementById("field-description").value.trim();
    const notes = document.getElementById("field-notes").value.trim();
    const interviewDate = document.getElementById("field-interview-date").value.trim();
    const interviewTime = document.getElementById("field-interview-time").value.trim();
    const interviewRound = document.getElementById("field-interview-round").value.trim();
    const interviewNotes = document.getElementById("field-interview-notes").value.trim();

    let isValid = true;

    if (!company) {
      setFieldError("field-company", "error-company", "Company name is required.");
      isValid = false;
    }
    if (!role) {
      setFieldError("field-role", "error-role", "Job role is required.");
      isValid = false;
    }
    if (!location) {
      setFieldError("field-location", "error-location", "Job location is required.");
      isValid = false;
    }
    if (!parseLocalDate(appliedDate)) {
      setFieldError("field-date", "error-date", "Enter a valid application date.");
      isValid = false;
    }
    if (!STATUSES.includes(status)) {
      setFieldError("field-status", "error-status", "Select a valid status.");
      isValid = false;
    }

    let cleanLink = "";
    if (rawLink) {
      cleanLink = sanitizeUrl(rawLink);
      if (!cleanLink) {
        setFieldError("field-link", "error-link", "Enter a valid URL starting with http:// or https://");
        isValid = false;
      }
    }

    if ((interviewTime || interviewRound || interviewNotes) && !interviewDate) {
      setFieldError(
        "field-interview-date",
        "error-interview-date",
        "Select an interview date if adding interview details."
      );
      isValid = false;
    } else if (interviewDate && !parseLocalDate(interviewDate)) {
      setFieldError("field-interview-date", "error-interview-date", "Enter a valid interview date.");
      isValid = false;
    }

    if (!isValid) return;

    const nowIso = new Date().toISOString();

    if (id) {
      const idx = state.applications.findIndex((a) => a.id === id);
      if (idx === -1) return;
      state.applications[idx] = {
        ...state.applications[idx],
        company,
        role,
        location,
        appliedDate,
        status,
        salary,
        link: cleanLink,
        description,
        notes,
        interviewDate,
        interviewTime,
        interviewRound,
        interviewNotes,
        updatedAt: nowIso
      };
      saveState();
      closeModal("application-modal");
      renderCurrentView();
      showToast(`Updated application for ${company}.`, "success");
    } else {
      const created = {
        id: generateId(),
        company,
        role,
        location,
        appliedDate,
        status,
        salary,
        link: cleanLink,
        description,
        notes,
        interviewDate,
        interviewTime,
        interviewRound,
        interviewNotes,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      state.applications.unshift(created);
      saveState();
      closeModal("application-modal");
      renderCurrentView();
      showToast(`Added ${company} — ${role}.`, "success");
    }
  }

  // =========================================================================
  // Detail View Modal Logic
  // =========================================================================

  function openDetailModal(appId) {
    const app = state.applications.find((a) => a.id === appId);
    if (!app) return;
    currentDetailAppId = app.id;

    document.getElementById("detail-avatar").textContent = getInitials(app.company);
    document.getElementById("detail-modal-title").textContent = app.company;
    document.getElementById("detail-role-subtitle").textContent = `${app.role} · ${app.location}`;

    const linkValue = app.link
      ? `<a href="${escapeHtml(app.link)}" target="_blank" rel="noopener noreferrer">Open Job Posting &nearr;</a>`
      : `<span class="text-muted">Not provided</span>`;

    const interviewSection = app.interviewDate
      ? `
        <div class="detail-interview-highlight">
          <strong>Scheduled Interview:</strong> ${escapeHtml(formatDate(app.interviewDate))}${app.interviewTime ? " at " + escapeHtml(formatTime(app.interviewTime)) : ""}${app.interviewRound ? " (" + escapeHtml(app.interviewRound) + ")" : ""}
          ${app.interviewNotes ? `<div style="margin-top:6px; white-space: pre-wrap;">${escapeHtml(app.interviewNotes)}</div>` : ""}
        </div>
      `
      : "";

    document.getElementById("detail-modal-body").innerHTML = `
      <div class="detail-meta-grid">
        <div class="detail-meta-box">
          <span class="detail-meta-label">Application Status</span>
          <div>${getStatusBadgeHtml(app.status)}</div>
        </div>
        <div class="detail-meta-box">
          <span class="detail-meta-label">Applied Date</span>
          <strong>${escapeHtml(formatDate(app.appliedDate))}</strong>
        </div>
        <div class="detail-meta-box">
          <span class="detail-meta-label">Salary / Compensation</span>
          <strong>${app.salary ? escapeHtml(app.salary) : "Not specified"}</strong>
        </div>
        <div class="detail-meta-box">
          <span class="detail-meta-label">Job Application Link</span>
          <div>${linkValue}</div>
        </div>
      </div>

      ${interviewSection}

      <div class="detail-section">
        <h4>Job Description</h4>
        <p class="detail-text-block">${app.description ? escapeHtml(app.description) : "No job description added."}</p>
      </div>

      <div class="detail-section">
        <h4>Application Notes</h4>
        <p class="detail-text-block">${app.notes ? escapeHtml(app.notes) : "No notes added."}</p>
      </div>
    `;

    openModal("detail-modal");
  }

  // =========================================================================
  // Schedule / Edit Interview Modal Logic
  // =========================================================================

  function openInterviewModal(appId = null) {
    const form = document.getElementById("interview-form");
    clearFormErrors(form);
    form.reset();

    const select = document.getElementById("interview-app-select");
    const newAppBox = document.getElementById("interview-new-app-fields");

    const options = state.applications
      .map(
        (app) =>
          `<option value="${escapeHtml(app.id)}">${escapeHtml(app.company)} — ${escapeHtml(app.role)}</option>`
      )
      .join("");

    select.innerHTML = `
      ${options}
      <option value="__new__">+ Create new job application...</option>
    `;

    if (appId && state.applications.some((a) => a.id === appId)) {
      const app = state.applications.find((a) => a.id === appId);
      select.value = app.id;
      newAppBox.hidden = true;
      document.getElementById("interview-modal-title").textContent = `Interview · ${app.company}`;
      document.getElementById("interview-date-input").value = app.interviewDate || addDaysISO(1);
      document.getElementById("interview-time-input").value = app.interviewTime || "10:00";
      document.getElementById("interview-round-input").value = app.interviewRound || "";
      document.getElementById("interview-notes-input").value = app.interviewNotes || "";
      document.getElementById("interview-set-status-checkbox").checked = true;
    } else if (state.applications.length > 0) {
      const firstUnscheduled =
        state.applications.find((a) => !a.interviewDate && a.status !== "Rejected") ||
        state.applications[0];
      select.value = firstUnscheduled.id;
      newAppBox.hidden = true;
      document.getElementById("interview-modal-title").textContent = "Schedule Interview";
      document.getElementById("interview-date-input").value =
        firstUnscheduled.interviewDate || addDaysISO(1);
      document.getElementById("interview-time-input").value =
        firstUnscheduled.interviewTime || "10:00";
      document.getElementById("interview-round-input").value =
        firstUnscheduled.interviewRound || "";
      document.getElementById("interview-notes-input").value =
        firstUnscheduled.interviewNotes || "";
      document.getElementById("interview-set-status-checkbox").checked = true;
    } else {
      select.value = "__new__";
      newAppBox.hidden = false;
      document.getElementById("interview-modal-title").textContent = "Schedule Interview";
      document.getElementById("interview-date-input").value = addDaysISO(1);
      document.getElementById("interview-time-input").value = "10:00";
      document.getElementById("interview-set-status-checkbox").checked = true;
    }

    openModal("interview-modal");
  }

  function handleInterviewTargetChange() {
    const select = document.getElementById("interview-app-select");
    const newAppBox = document.getElementById("interview-new-app-fields");
    const val = select.value;

    if (val === "__new__") {
      newAppBox.hidden = false;
      document.getElementById("interview-round-input").value = "";
      document.getElementById("interview-notes-input").value = "";
    } else {
      newAppBox.hidden = true;
      const app = state.applications.find((a) => a.id === val);
      if (app) {
        if (app.interviewDate) document.getElementById("interview-date-input").value = app.interviewDate;
        if (app.interviewTime) document.getElementById("interview-time-input").value = app.interviewTime;
        document.getElementById("interview-round-input").value = app.interviewRound || "";
        document.getElementById("interview-notes-input").value = app.interviewNotes || "";
      }
    }
  }

  function handleInterviewSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    clearFormErrors(form);

    const targetId = document.getElementById("interview-app-select").value;
    const interviewDate = document.getElementById("interview-date-input").value.trim();
    const interviewTime = document.getElementById("interview-time-input").value.trim();
    const interviewRound = document.getElementById("interview-round-input").value.trim();
    const interviewNotes = document.getElementById("interview-notes-input").value.trim();
    const setStatusScheduled = document.getElementById("interview-set-status-checkbox").checked;

    let isValid = true;

    if (!parseLocalDate(interviewDate)) {
      setFieldError("interview-date-input", "error-interview-modal-date", "Valid interview date is required.");
      isValid = false;
    }
    if (!/^\d{2}:\d{2}$/.test(interviewTime)) {
      setFieldError("interview-time-input", "error-interview-modal-time", "Interview time is required.");
      isValid = false;
    }

    let newCompany = "";
    let newRole = "";
    let newLocation = "";

    if (targetId === "__new__") {
      newCompany = document.getElementById("interview-new-company").value.trim();
      newRole = document.getElementById("interview-new-role").value.trim();
      newLocation = document.getElementById("interview-new-location").value.trim();
      if (!newCompany) {
        setFieldError("interview-new-company", "error-interview-company", "Company name is required.");
        isValid = false;
      }
      if (!newRole) {
        setFieldError("interview-new-role", "error-interview-role", "Job role is required.");
        isValid = false;
      }
      if (!newLocation) {
        setFieldError("interview-new-location", "error-interview-location", "Location is required.");
        isValid = false;
      }
    }

    if (!isValid) return;

    const nowIso = new Date().toISOString();

    if (targetId === "__new__") {
      const created = {
        id: generateId(),
        company: newCompany,
        role: newRole,
        location: newLocation,
        appliedDate: todayISO(),
        salary: "",
        link: "",
        description: "",
        notes: "",
        status: setStatusScheduled ? "Interview Scheduled" : "Applied",
        interviewDate,
        interviewTime,
        interviewRound,
        interviewNotes,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      state.applications.unshift(created);
      saveState();
      closeModal("interview-modal");
      renderCurrentView();
      showToast(`Scheduled interview with ${newCompany}.`, "success");
    } else {
      const idx = state.applications.findIndex((a) => a.id === targetId);
      if (idx === -1) return;
      const app = state.applications[idx];
      state.applications[idx] = {
        ...app,
        interviewDate,
        interviewTime,
        interviewRound,
        interviewNotes,
        status: setStatusScheduled ? "Interview Scheduled" : app.status,
        updatedAt: nowIso
      };
      saveState();
      closeModal("interview-modal");
      renderCurrentView();
      showToast(`Interview saved for ${app.company}.`, "success");
    }
  }

  // =========================================================================
  // Confirmation Dialog & Deletion / Clearing Actions
  // =========================================================================

  function openConfirmDialog({ title, message, confirmLabel = "Confirm", danger = true, onConfirm }) {
    document.getElementById("confirm-modal-title").textContent = title;
    document.getElementById("confirm-modal-message").textContent = message;
    const proceedBtn = document.getElementById("confirm-proceed-btn");
    proceedBtn.textContent = confirmLabel;
    proceedBtn.className = danger ? "btn btn-danger" : "btn btn-primary";
    pendingConfirmAction = onConfirm;
    openModal("confirm-modal");
  }

  function requestDeleteApplication(appId) {
    const app = state.applications.find((a) => a.id === appId);
    if (!app) return;

    openConfirmDialog({
      title: "Delete Application",
      message: `Are you sure you want to delete "${app.company} — ${app.role}"? This action cannot be undone.`,
      confirmLabel: "Delete Application",
      danger: true,
      onConfirm: () => {
        state.applications = state.applications.filter((a) => a.id !== appId);
        saveState();
        closeModal("detail-modal");
        renderCurrentView();
        showToast(`Deleted ${app.company} application.`, "warning");
      }
    });
  }

  function requestRemoveInterview(appId) {
    const app = state.applications.find((a) => a.id === appId);
    if (!app) return;

    openConfirmDialog({
      title: "Remove Interview Schedule",
      message: `Clear the scheduled interview date and notes for "${app.company} — ${app.role}"? The job application itself will remain saved.`,
      confirmLabel: "Remove Schedule",
      danger: true,
      onConfirm: () => {
        const idx = state.applications.findIndex((a) => a.id === appId);
        if (idx !== -1) {
          state.applications[idx] = {
            ...state.applications[idx],
            interviewDate: "",
            interviewTime: "",
            interviewRound: "",
            interviewNotes: "",
            updatedAt: new Date().toISOString()
          };
          saveState();
          renderCurrentView();
          showToast(`Removed interview schedule for ${app.company}.`, "info");
        }
      }
    });
  }

  function updateApplicationStatus(appId, newStatus) {
    if (!STATUSES.includes(newStatus)) return;
    const idx = state.applications.findIndex((a) => a.id === appId);
    if (idx === -1) return;
    const prev = state.applications[idx];
    if (prev.status === newStatus) return;

    state.applications[idx] = {
      ...prev,
      status: newStatus,
      updatedAt: new Date().toISOString()
    };
    saveState();
    renderCurrentView();
    showToast(`Moved ${prev.company} to ${newStatus}.`, "success");
  }

  // =========================================================================
  // Settings, Export & Import Actions
  // =========================================================================

  function handleSaveSettings(event) {
    event.preventDefault();
    const userName =
      document.getElementById("settings-user-name").value.trim() || DEFAULT_SETTINGS.userName;
    const theme = document.getElementById("settings-theme-select").value === "dark" ? "dark" : "light";
    const reminderDays = Number(document.getElementById("settings-reminder-days").value) || 7;
    const defaultView = document.getElementById("settings-default-view").value || "dashboard";

    state.settings = normalizeSettings({
      userName,
      theme,
      reminderDays,
      defaultView
    });

    applyTheme(state.settings.theme);
    saveState();
    renderCurrentView();
    showToast("Workspace preferences saved.", "success");
  }

  function exportJsonData() {
    const payload = {
      app: "CareerPulse",
      version: 1,
      exportedAt: new Date().toISOString(),
      applications: state.applications,
      settings: state.settings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `careerpulse-backup-${todayISO()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Exported backup JSON file.", "success");
  }

  function handleImportFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const rawList = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.applications)
          ? parsed.applications
          : null;

        if (!rawList) {
          showToast("Invalid JSON format: expected an applications list.", "danger");
          return;
        }

        const normalized = rawList.map(normalizeApplication).filter(Boolean);
        if (normalized.length === 0 && rawList.length > 0) {
          showToast("No valid application records found in file.", "danger");
          return;
        }

        openConfirmDialog({
          title: "Import Backup Data",
          message: `Replace your current ${state.applications.length} records with ${normalized.length} imported application${normalized.length === 1 ? "" : "s"}?`,
          confirmLabel: "Import Records",
          danger: false,
          onConfirm: () => {
            state.applications = normalized;
            if (parsed && parsed.settings) {
              state.settings = normalizeSettings(parsed.settings);
              applyTheme(state.settings.theme);
            }
            saveState();
            renderCurrentView();
            showToast(`Imported ${normalized.length} application records.`, "success");
          }
        });
      } catch {
        showToast("Could not parse the selected JSON file.", "danger");
      }
    };
    reader.readAsText(file);
  }

  function requestLoadDemoData() {
    if (state.applications.length === 0) {
      state.applications = createDemoApplications();
      saveState();
      renderCurrentView();
      showToast("Sample demo data loaded.", "success");
      return;
    }

    openConfirmDialog({
      title: "Load Sample Demo Data",
      message: `Replace your current ${state.applications.length} applications with fresh sample demo data?`,
      confirmLabel: "Load Demo Data",
      danger: false,
      onConfirm: () => {
        state.applications = createDemoApplications();
        saveState();
        renderCurrentView();
        showToast("Sample demo data loaded.", "success");
      }
    });
  }

  function requestClearAllData() {
    if (state.applications.length === 0) {
      showToast("All records are already empty.", "info");
      return;
    }

    openConfirmDialog({
      title: "Clear All Records",
      message: `This will permanently delete all ${state.applications.length} job applications and scheduled interviews from your browser's LocalStorage.`,
      confirmLabel: "Clear All Data",
      danger: true,
      onConfirm: () => {
        state.applications = [];
        saveState();
        renderCurrentView();
        showToast("All application records cleared.", "warning");
      }
    });
  }

  // =========================================================================
  // Event Binding & Delegation
  // =========================================================================

  function resetApplicationFilters() {
    filters.search = "";
    filters.status = "all";
    filters.location = "all";
    filters.sort = "date-desc";

    document.getElementById("app-search-input").value = "";
    document.getElementById("app-status-filter").value = "all";
    document.getElementById("app-location-filter").value = "all";
    document.getElementById("app-sort-select").value = "date-desc";
    document.getElementById("topbar-quick-search").value = "";
    renderApplications();
  }

  function bindEvents() {
    // Sidebar & Mobile Drawer Navigation
    document.querySelectorAll(".sidebar-nav .nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    document.querySelector("[data-nav-link='dashboard']").addEventListener("click", (e) => {
      e.preventDefault();
      switchView("dashboard");
    });

    document.getElementById("mobile-menu-btn").addEventListener("click", openMobileSidebar);
    document.getElementById("sidebar-close-btn").addEventListener("click", closeMobileSidebar);
    document.getElementById("sidebar-backdrop").addEventListener("click", closeMobileSidebar);

    // Theme Toggles
    document.getElementById("sidebar-theme-btn").addEventListener("click", toggleTheme);
    document.getElementById("topbar-theme-btn").addEventListener("click", toggleTheme);

    // Global Add Application Triggers
    ["topbar-add-btn", "apps-view-add-btn", "kanban-add-btn", "empty-add-app-btn", "analytics-add-btn"].forEach(
      (btnId) => {
        document.getElementById(btnId).addEventListener("click", () => openApplicationModal());
      }
    );

    // Dashboard Shortcuts & KPI Cards
    document.getElementById("dash-schedule-btn").addEventListener("click", () => openInterviewModal());
    document.getElementById("dash-kanban-btn").addEventListener("click", () => switchView("kanban"));

    document.querySelectorAll("[data-goto-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.gotoView));
    });

    document.querySelectorAll("[data-kpi-filter]").forEach((card) => {
      card.addEventListener("click", () => {
        const statusFilter = card.dataset.kpiFilter;
        filters.status = statusFilter;
        document.getElementById("app-status-filter").value = statusFilter;
        switchView("applications");
      });
    });

    // Topbar Quick Search
    const quickSearchInput = document.getElementById("topbar-quick-search");
    quickSearchInput.addEventListener("input", (e) => {
      const value = e.target.value;
      filters.search = value;
      filters.kanbanSearch = value;
      document.getElementById("app-search-input").value = value;
      document.getElementById("kanban-search-input").value = value;

      if (activeView === "applications") {
        renderApplications();
      } else if (activeView === "kanban") {
        renderKanban();
      }
    });

    quickSearchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && activeView !== "applications" && activeView !== "kanban") {
        switchView("applications");
      }
    });

    // All Applications Filters
    document.getElementById("app-search-input").addEventListener("input", (e) => {
      filters.search = e.target.value;
      renderApplications();
    });

    document.getElementById("app-status-filter").addEventListener("change", (e) => {
      filters.status = e.target.value;
      renderApplications();
    });

    document.getElementById("app-location-filter").addEventListener("change", (e) => {
      filters.location = e.target.value;
      renderApplications();
    });

    document.getElementById("app-sort-select").addEventListener("change", (e) => {
      filters.sort = e.target.value;
      renderApplications();
    });

    document.getElementById("app-reset-filters-btn").addEventListener("click", resetApplicationFilters);
    document.getElementById("empty-clear-filters-btn").addEventListener("click", resetApplicationFilters);

    // Kanban Search & Drag-and-Drop Delegation
    document.getElementById("kanban-search-input").addEventListener("input", (e) => {
      filters.kanbanSearch = e.target.value;
      renderKanban();
    });

    const kanbanBoard = document.getElementById("kanban-board");

    kanbanBoard.addEventListener("dragstart", (e) => {
      const card = e.target.closest(".kanban-card");
      if (!card) return;
      draggedAppId = card.dataset.id;
      card.classList.add("dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", draggedAppId);
      }
    });

    kanbanBoard.addEventListener("dragend", (e) => {
      const card = e.target.closest(".kanban-card");
      if (card) card.classList.remove("dragging");
      draggedAppId = null;
      kanbanBoard.querySelectorAll(".kanban-column.drag-over").forEach((col) => {
        col.classList.remove("drag-over");
      });
    });

    kanbanBoard.addEventListener("dragover", (e) => {
      const column = e.target.closest(".kanban-column");
      if (!column) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      column.classList.add("drag-over");
    });

    kanbanBoard.addEventListener("dragleave", (e) => {
      const column = e.target.closest(".kanban-column");
      if (!column) return;
      if (!column.contains(e.relatedTarget)) {
        column.classList.remove("drag-over");
      }
    });

    kanbanBoard.addEventListener("drop", (e) => {
      const column = e.target.closest(".kanban-column");
      if (!column) return;
      e.preventDefault();
      column.classList.remove("drag-over");

      const id = draggedAppId || (e.dataTransfer ? e.dataTransfer.getData("text/plain") : "");
      const targetStatus = column.dataset.status;
      if (id && targetStatus) {
        updateApplicationStatus(id, targetStatus);
      }
    });

    // Interview Page Tabs & Buttons
    document.querySelectorAll(".interview-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeInterviewTab = btn.dataset.interviewTab;
        renderInterviews(computeMetrics());
      });
    });

    document.getElementById("add-interview-btn").addEventListener("click", () => openInterviewModal());
    document
      .getElementById("empty-schedule-interview-btn")
      .addEventListener("click", () => openInterviewModal());

    // Global Click & Change Delegation for Dynamically Rendered Action Controls
    document.getElementById("main-content").addEventListener("click", (e) => {
      const target = e.target.closest("[data-action]");
      if (!target) return;

      const action = target.dataset.action;
      const id = target.dataset.id;

      if (action === "view-detail" && id) {
        openDetailModal(id);
      } else if (action === "edit-app" && id) {
        openApplicationModal(id);
      } else if (action === "delete-app" && id) {
        requestDeleteApplication(id);
      } else if (action === "edit-interview" && id) {
        openInterviewModal(id);
      } else if (action === "remove-interview" && id) {
        requestRemoveInterview(id);
      } else if (action === "add-in-status") {
        openApplicationModal(null, target.dataset.status || "Applied");
      } else if (action === "open-add-modal") {
        openApplicationModal();
      }
    });

    document.getElementById("main-content").addEventListener("change", (e) => {
      const select = e.target.closest("select[data-action='quick-status']");
      if (!select) return;
      updateApplicationStatus(select.dataset.id, select.value);
    });

    // Forms & Modals
    document.getElementById("application-form").addEventListener("submit", handleApplicationSubmit);
    document.getElementById("interview-app-select").addEventListener("change", handleInterviewTargetChange);
    document.getElementById("interview-form").addEventListener("submit", handleInterviewSubmit);

    document.getElementById("detail-edit-btn").addEventListener("click", () => {
      const id = currentDetailAppId;
      closeModal("detail-modal");
      if (id) openApplicationModal(id);
    });

    document.getElementById("detail-schedule-btn").addEventListener("click", () => {
      const id = currentDetailAppId;
      closeModal("detail-modal");
      if (id) openInterviewModal(id);
    });

    document.getElementById("detail-delete-btn").addEventListener("click", () => {
      if (currentDetailAppId) requestDeleteApplication(currentDetailAppId);
    });

    document.getElementById("confirm-proceed-btn").addEventListener("click", () => {
      const action = pendingConfirmAction;
      pendingConfirmAction = null;
      closeModal("confirm-modal");
      if (typeof action === "function") action();
    });

    // Modal Close Buttons & Backdrop Click
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });

    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });

    // Escape Key Closes Open Modal or Mobile Sidebar
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      const openModals = Array.from(document.querySelectorAll(".modal-overlay")).filter((m) => !m.hidden);
      if (openModals.length > 0) {
        closeModal(openModals[openModals.length - 1].id);
        return;
      }
      closeMobileSidebar();
    });

    // Settings Form & Data Management Actions
    document.getElementById("settings-form").addEventListener("submit", handleSaveSettings);
    document.getElementById("export-data-btn").addEventListener("click", exportJsonData);
    document
      .getElementById("import-data-btn")
      .addEventListener("click", () => document.getElementById("import-data-input").click());
    document.getElementById("import-data-input").addEventListener("change", handleImportFile);
    document.getElementById("load-demo-btn").addEventListener("click", requestLoadDemoData);
    document.getElementById("clear-all-btn").addEventListener("click", requestClearAllData);
  }

  // =========================================================================
  // Initialization
  // =========================================================================

  function init() {
    loadState();
    applyTheme(state.settings.theme);
    bindEvents();
    switchView(state.settings.defaultView || "dashboard");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
