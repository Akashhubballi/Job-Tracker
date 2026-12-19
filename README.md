# CareerPulse — Smart Job Application & Interview Tracker

A modern, responsive SaaS-style job application and interview management system built purely with **HTML, CSS, and Vanilla JavaScript**. All records, interview schedules, notes, and user preferences are persisted directly in the browser via **LocalStorage**—with zero backend, zero external APIs, and zero frontend frameworks.

---

## Project Overview

**CareerPulse** helps job seekers stay organized throughout their entire hiring pipeline. From initial submission to final offer, you can track application details, move candidates visually across Kanban stages, manage upcoming interview dates with urgency highlights, analyze pipeline metrics, and back up your data locally.

---

## Features

- **Interactive Dashboard**:
  - Live KPI metrics: Total Applications, In Progress, Interviews Scheduled, Selected, and Rejected.
  - Clickable KPI cards to jump directly to filtered views.
  - Recently added applications list, stacked pipeline breakdown, conversion rates, and upcoming interviews preview.
- **Full Job Application Management (CRUD)**:
  - Add, view, edit, and delete applications with custom confirmation dialogs.
  - Track Company Name, Job Role, Job Location, Application Date, Salary (optional), Job Description (optional), Job Application Link (optional), Notes, and Status.
  - Five structured pipeline stages: **Applied**, **Shortlisted**, **Interview Scheduled**, **Selected**, and **Rejected**.
- **Drag-and-Drop Kanban Board**:
  - Five status columns with live card counts and quick column add buttons.
  - HTML5 drag-and-drop between columns plus accessible card-level status selectors for touch and keyboard users.
  - Instant `LocalStorage` synchronization on every status transition.
- **Search, Filtering & Sorting**:
  - Instant search by company name or job role.
  - Filter by application status (including active in-progress filter) and dynamically populated job locations.
  - Sort by application date (newest or oldest), company name, or pipeline stage.
- **Interview Schedule Management**:
  - Dedicated Interview Schedule page with **Upcoming**, **Past**, and **All Scheduled** views.
  - Store interview dates, times, rounds/formats, and preparation notes.
  - Automatic urgency highlighting (`Today`, `Tomorrow`, and configurable upcoming reminder window).
- **Zero-Dependency Analytics**:
  - Pure Vanilla JS + SVG Donut Chart for status distribution with interactive hover readouts.
  - Stage-by-stage breakdown bars, Advancement Rate, Interview Conversion Rate, and Offer Success Rate.
  - Pure SVG Monthly Application Activity bar chart across the last 6 months plus top locations and compensation coverage insights.
- **Data Management & Customization**:
  - Preloaded realistic sample demo data for first-time visitors.
  - Light and Dark themes, customizable display name, reminder window, and default landing view.
  - JSON backup export & import, reload demo data, and clear-all-records with confirmation.
  - Graceful empty states across every view and strict inline form validation.

---

## Technologies Used

- **HTML5**: Semantic structure, accessible landmarks, ARIA roles, and modal dialogs.
- **CSS3**: Custom properties (CSS variables), CSS Grid, Flexbox, responsive breakpoints, Light/Dark themes, and smooth transitions.
- **Vanilla JavaScript (ES6+)**: Modular DOM rendering, HTML5 Drag & Drop API, SVG chart generation, and `LocalStorage` state management.
- **SVG Assets**: Custom lightweight vector logo, favicon, and empty-state graphics in `assets/`.

---

## Project Structure

```text
smart-job-tracker/
├── index.html          # Semantic application shell, 6 views, and modal dialogs
├── style.css           # Responsive SaaS design system, Light/Dark themes, Kanban & table styles
├── script.js           # LocalStorage persistence, CRUD, filtering, drag-and-drop, SVG charts
├── assets/
│   ├── favicon.svg     # Browser tab icon
│   ├── logo.svg        # Sidebar brand mark
│   └── empty-state.svg # Empty state illustration
└── README.md           # Project documentation and deployment guide
```

---

## Local Setup Instructions

Because CareerPulse is a 100% static client-side application with no build step or dependencies, you can run it locally in seconds:

### Option 1: Open Directly in Browser
1. Clone or download this repository.
2. Open `index.html` in any modern web browser (Chrome, Edge, Firefox, or Safari).

### Option 2: Run with a Local Static Server (Recommended)
```bash
# Using Python 3
python -m http.server 8080

# Or using Node.js
npx serve .
```
Then visit `http://localhost:8080` (or the port shown in your terminal).

---

## Deploying to Vercel

CareerPulse is ready for zero-configuration static deployment on **Vercel**:

### Option A: Deploy via Vercel Dashboard (GitHub)
1. Push this project folder to a GitHub repository.
2. Log in to [Vercel](https://vercel.com/) and click **Add New Project**.
3. Import your GitHub repository.
4. Keep the default settings:
   - **Framework Preset**: `Other` (no framework)
   - **Build Command**: *(leave empty)*
   - **Output Directory**: `.` (root)
5. Click **Deploy**. Your site will be live on a `*.vercel.app` URL within seconds.

### Option B: Deploy via Vercel CLI
```bash
npm install -g vercel
cd smart-job-tracker
vercel --prod
```

---

## Browser Privacy & Persistence

All application records and preferences are stored exclusively in your browser's `LocalStorage` under the key `careerpulse_tracker_v1`. Data remains intact across page refreshes and browser restarts on the same origin, and can be exported to JSON or cleared anytime from **Settings**.
