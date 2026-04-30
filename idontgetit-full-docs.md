
# I DON'T GET IT STUDY TRACKER

## Full Documentation (Production-Ready)

---

# 1. Introduction

“I DON’T GET IT” Study Tracker is a Progressive Web App (PWA) designed to help students:

- Track confusing topics
- Identify weak areas
- Monitor study progress
- Apply spaced repetition
- Turn confusion into actionable insights

---

# 2. System Architecture

## High-Level Architecture

```
┌──────────────────────────────┐
│         React App (UI)       │
│  Pages + Components + Hooks  │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│     Application Services     │
│ Topic / Notes / Reviews API  │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│        IndexedDB (idb)       │
│   Local-first persistence    │
└──────────────────────────────┘

PWA Layer:
- Service Worker
- Manifest
- Offline Cache
```

---

# 3. Installation Guide

## Step 1: Create Project

```bash
npm create vite@latest idontgetit-study-tracker -- --template react-ts
cd idontgetit-study-tracker
```

## Step 2: Install Dependencies

```bash
npm install react-router-dom idb lucide-react recharts
npm install vite-plugin-pwa
npm install react-hook-form zod @hookform/resolvers
```

## Step 3: Install UI

```bash
npx shadcn@latest init
npx shadcn@latest add button card input dialog select badge tabs sheet dropdown-menu toast calendar progress
```

---

# 4. Project Structure

```
src/
  app/
  components/
  pages/
  hooks/
  services/
  utils/
  types/
  constants/
```

---

# 5. Data Models

```ts
export interface Topic {
  id: string;
  subject: string;
  title: string;
  description: string;
  difficultyLevel: number;
  priority: string;
  status: string;
  confidenceLevel: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  nextReviewDate?: string;
}
```

---

# 6. IndexedDB Setup

```ts
import { openDB } from "idb";

export const db = openDB("study-tracker", 1, {
  upgrade(db) {
    db.createObjectStore("topics", { keyPath: "id" });
  }
});
```

---

# 7. Routing

```tsx
import { createBrowserRouter } from "react-router-dom";

export const router = createBrowserRouter([
  { path: "/", element: <DashboardPage /> },
  { path: "/topics", element: <TopicsPage /> },
]);
```

---

# 8. PWA Configuration

```ts
VitePWA({
  registerType: "autoUpdate",
  manifest: {
    name: "I DON'T GET IT",
    short_name: "Study Tracker",
    display: "standalone",
  }
})
```

---

# 9. UI Design Principles

- Mobile-first
- Accessible (ARIA + keyboard navigation)
- Clean layout
- Friendly microcopy

---

# 10. Example Component

```tsx
export function StatCard({ title, value }) {
  return (
    <div className="p-4 rounded-xl shadow">
      <h3>{title}</h3>
      <p className="text-2xl">{value}</p>
    </div>
  );
}
```

---

# 11. Review Algorithm

```ts
export function getNextReviewDate(level: number) {
  const days = [1,2,4,7,14][Math.floor(level/2)];
  const d = new Date();
  d.setDate(d.getDate()+days);
  return d.toISOString();
}
```

---

# 12. Performance Strategy

- Lazy loading
- Code splitting
- IndexedDB caching
- Memoization

---

# 13. Accessibility Checklist

- Semantic HTML
- Keyboard navigation
- Color contrast
- Screen reader labels

---

# 14. Deployment

```bash
npm run build
npm run preview
```

Deploy to:
- Vercel
- Netlify

---

# 15. Future Enhancements

- AI study recommendations
- Sync across devices
- Collaboration features
- Gamification

---

# END OF DOCUMENTATION
