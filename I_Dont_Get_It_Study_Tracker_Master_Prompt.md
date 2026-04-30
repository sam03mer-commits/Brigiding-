# “I Don’t Get It” Study Tracker — Master Prompt

Create and develop a scalable Progressive Web App system called **“I Don’t Get It” Study Tracker**, an AI-powered study application that helps users upload files or notes, highlight confusing parts, and instantly receive simple, easy-to-understand explanations.

The system must be built using **React** as the framework, **Tailwind CSS** for styling, and **shadcn/ui** for modern UI components. Ensure the app has a clean modular architecture, responsive and accessible design, reusable components, optimized performance, and full PWA capabilities.

---

## System Overview

**“I Don’t Get It” Study Tracker** is designed for students who struggle to understand study materials. Users can upload notes, documents, or manually type study content. While reviewing, they can highlight confusing sections and click an **“I Don’t Get It”** button to receive a simplified explanation powered by AI.

The system also tracks confusion moments during study sessions to identify weak topics, recurring problems, focus issues, and study patterns. Based on these insights, the app provides personalized review suggestions to help users improve understanding.

---

## Core Features

### 1. User Authentication

- Login and registration system
- Secure user dashboard
- User profile with name, course/program, year level, and study goals

### 2. Study Material Upload

- Upload PDF, DOCX, TXT, or image-based notes
- Manual note input editor
- Organized study library
- File preview and reading interface

### 3. Confusion Highlighting System

- Allow users to highlight confusing sentences, paragraphs, or concepts
- “I Don’t Get It” button for selected text
- Save highlighted confusion moments
- Add optional student remarks such as “too hard,” “unclear,” or “needs example”

### 4. AI Explanation Feature

- Generate simple explanations
- Provide examples, analogies, and step-by-step breakdowns
- Offer shorter or more detailed explanation options
- Include “Explain like I’m a beginner” mode

### 5. Study Session Tracker

- Start, pause, and end study sessions
- Track time spent studying
- Record number of confusion moments
- Identify topics that caused the most confusion
- Track focus interruptions and repeated difficult areas

### 6. Insights Dashboard

- Display weak topics
- Show confusion frequency
- Show study time trends
- Identify repeated confusing concepts
- Provide personalized review recommendations
- Display progress charts and learning patterns

### 7. Review Suggestions

- Generate review tasks based on weak topics
- Suggest topics to revisit
- Create mini-review lists
- Recommend focused study sessions
- Provide reminders for repeated confusing areas

### 8. Notes and Explanation History

- Save all highlighted confusing parts
- Save AI explanations
- Allow users to revisit past confusion moments
- Mark topics as “understood”
- Filter by subject, date, difficulty, or topic

---

## Main Pages

- Landing Page
- Login Page
- Register Page
- Student Dashboard
- Study Library Page
- Upload Notes Page
- Study Reader Page
- AI Explanation Panel
- Confusion History Page
- Study Session Tracker Page
- Insights and Analytics Page
- Review Suggestions Page
- Profile and Settings Page

---

## UI/UX Requirements

Design a clean, modern, student-friendly interface using **Tailwind CSS** and **shadcn/ui**. The layout must be responsive for desktop, tablet, and mobile devices.

Use:

- Cards for study materials and insights
- Tabs for explanations and history
- Dialogs for AI explanation popups
- Progress bars for study goals
- Charts for confusion trends
- Badges for weak topics
- Buttons for highlighting and saving explanations
- Toast notifications for user actions

---

## Technical Requirements

Use a modular React architecture with organized folders:

```txt
components/
pages/
layouts/
hooks/
services/
utils/
data/
context/
assets/
```

Create reusable components such as:

- Navbar
- Sidebar
- StudyCard
- UploadBox
- ReaderPanel
- HighlightToolbar
- ExplanationCard
- ConfusionLogCard
- InsightChart
- ReviewTaskCard
- SessionTimer
- EmptyState
- LoadingState

---

## PWA Requirements

The app must include full Progressive Web App support:

- Web app manifest
- Service worker
- Offline fallback page
- Installable app experience
- App icons
- Splash screen support
- Caching strategy for static assets
- Responsive mobile-first layout

---

## Performance Requirements

- Lazy loading for routes
- Code splitting
- Optimized images and assets
- Efficient state management
- Fast page loading
- Accessible semantic HTML
- Keyboard-friendly navigation
- ARIA labels where needed

---

## Design Style

Use a soft academic design style with a calm and focused feel.

Suggested theme:

- Clean white or light background
- Soft blue, purple, or green accents
- Rounded cards
- Minimal shadows
- Clear readable typography
- Friendly icons
- Simple dashboard layout

---

## Expected Output

Generate a complete scalable React PWA structure for **“I Don’t Get It” Study Tracker** with responsive UI, reusable components, shadcn/ui integration, Tailwind styling, dashboard pages, study tracking features, AI explanation flow, confusion analytics, review suggestions, and full PWA setup.
