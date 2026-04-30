import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import Meter from './components/Meter';
import StatCard from './components/StatCard';
import { generateMockExplanation } from './services/aiExplanationService';
import { isSupabaseConfigured } from './services/supabaseClient';
import {
  getCurrentUser,
  loadStudyData,
  replaceStudyData,
  saveProfile,
  signInWithEmail,
  signOut,
  signUpWithEmail,
} from './services/studyBackendService';

const DB_NAME = 'idontgetit-study-tracker';
const DB_VERSION = 1;
const DB_STORE = 'app-data';
const TOPICS_RECORD_KEY = 'topics';
const HIGHLIGHTS_RECORD_KEY = 'highlights';
const SESSIONS_RECORD_KEY = 'study-sessions';
const STORAGE_KEY = 'idontgetit.topics.v2';
const LEGACY_STORAGE_KEY = 'idontgetit.topics.v1';
const THEME_KEY = 'idontgetit.darkMode.v1';
const REMINDERS_KEY = 'idontgetit.reminders.v1';
const PROFILE_KEY = 'idontgetit.profile.v1';

const emptyProfile = {
  name: 'Student',
  email: '',
  course: '',
  yearLevel: '',
  goals: 'Understand weak topics and review consistently.',
  signedIn: false,
};

const starterTopics = [
  {
    id: 'sample-1',
    subject: 'Mathematics',
    title: 'Factoring quadratic trinomials',
    description: 'I know the formula, but choosing the right factors still feels slow.',
    difficultyLevel: 4,
    priority: 'High',
    status: 'Learning',
    confidenceLevel: 2,
    tags: ['algebra', 'exam'],
    attachments: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    nextReviewDate: getNextReviewDate(2),
    reviewCount: 1,
  },
  {
    id: 'sample-2',
    subject: 'Science',
    title: 'Balancing chemical equations',
    description: 'Need more practice spotting coefficients without changing formulas.',
    difficultyLevel: 3,
    priority: 'Medium',
    status: 'Needs review',
    confidenceLevel: 3,
    tags: ['chemistry'],
    attachments: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    nextReviewDate: getNextReviewDate(3),
    reviewCount: 0,
  },
];

const emptyForm = {
  subject: '',
  title: '',
  description: '',
  difficultyLevel: 3,
  priority: 'Medium',
  status: 'Learning',
  confidenceLevel: 2,
  tags: '',
  attachments: [],
};

function createId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeTopic(topic) {
  return {
    ...topic,
    difficultyLevel: Number(topic.difficultyLevel) || 3,
    confidenceLevel: Number(topic.confidenceLevel) || 2,
    tags: Array.isArray(topic.tags) ? topic.tags : [],
    attachments: Array.isArray(topic.attachments) ? topic.attachments : [],
    reviewCount: Number(topic.reviewCount) || 0,
    nextReviewDate: topic.nextReviewDate || getNextReviewDate(topic.confidenceLevel || 2),
  };
}

function openStudyDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getDbRecord(key) {
  const db = await openStudyDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(DB_STORE, 'readonly');
    const request = transaction.objectStore(DB_STORE).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
  });
}

async function setDbRecord(key, value) {
  const db = await openStudyDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(DB_STORE, 'readwrite');
    transaction.objectStore(DB_STORE).put(value, key);
    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
    transaction.onabort = () => {
      db.close();
      reject(transaction.error);
    };
  });
}

async function loadSavedTopics() {
  try {
    const indexedDbTopics = await getDbRecord(TOPICS_RECORD_KEY);
    if (Array.isArray(indexedDbTopics)) return indexedDbTopics.map(normalizeTopic);
  } catch {
    // The app can still fall back to legacy storage or starter data.
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (saved) return JSON.parse(saved).map(normalizeTopic);
  } catch {
    // Ignore unreadable legacy payloads.
  }

  return starterTopics;
}

async function loadSavedHighlights() {
  try {
    const highlights = await getDbRecord(HIGHLIGHTS_RECORD_KEY);
    if (Array.isArray(highlights)) return highlights;
  } catch {
    // Highlight history is helpful, but not required for the app to run.
  }

  return [];
}

async function loadSavedSessions() {
  try {
    const sessions = await getDbRecord(SESSIONS_RECORD_KEY);
    if (Array.isArray(sessions)) return sessions;
  } catch {
    // Session history should never block the core tracker.
  }

  return [];
}

function getNextReviewDate(level) {
  const intervals = [1, 2, 4, 7, 14];
  const index = Math.max(0, Math.min(intervals.length - 1, Math.floor(Number(level) - 1)));
  const date = new Date();
  date.setDate(date.getDate() + intervals[index]);
  return date.toISOString();
}

function formatDate(value) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(value));
}

function isDue(value) {
  const reviewDate = new Date(value);
  const today = new Date();
  reviewDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return reviewDate <= today;
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, Number(value)));
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

async function fileToAttachment(file) {
  return {
    id: createId(),
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size,
    dataUrl: await readFileAsDataUrl(file),
    createdAt: new Date().toISOString(),
  };
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function topicsToCsv(topics) {
  const headers = [
    'Subject',
    'Topic',
    'Description',
    'Difficulty',
    'Priority',
    'Status',
    'Confidence',
    'Tags',
    'Next review',
    'Reviews',
    'Attachments',
    'Updated',
  ];
  const rows = topics.map((topic) => [
    topic.subject,
    topic.title,
    topic.description,
    topic.difficultyLevel,
    topic.priority,
    topic.status,
    topic.confidenceLevel,
    topic.tags.join(', '),
    topic.nextReviewDate,
    topic.reviewCount,
    topic.attachments.map((attachment) => attachment.name).join(', '),
    topic.updatedAt,
  ]);

  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

function encodeSyncCode(payload) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
}

function decodeSyncCode(value) {
  return JSON.parse(decodeURIComponent(escape(atob(value.trim()))));
}

function cleanExcerpt(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function firstSentence(text) {
  const cleaned = cleanExcerpt(text);
  const sentence = cleaned.match(/[^.!?]+[.!?]?/);
  return sentence ? sentence[0].trim() : cleaned;
}

function trimWords(text, limit) {
  const words = cleanExcerpt(text).split(' ').filter(Boolean);
  if (words.length <= limit) return words.join(' ');
  return `${words.slice(0, limit).join(' ')}...`;
}

function minutesBetween(start, end) {
  return Math.max(1, Math.round((new Date(end) - new Date(start)) / 60000));
}

function countBy(items, getKey) {
  return items.reduce((counts, item) => {
    const key = getKey(item) || 'Unsorted';
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
}

function topEntry(counts) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
}

function loadProfile() {
  try {
    const saved = localStorage.getItem(PROFILE_KEY);
    return saved ? { ...emptyProfile, ...JSON.parse(saved) } : emptyProfile;
  } catch {
    return emptyProfile;
  }
}

function App() {
  const [topics, setTopics] = useState([]);
  const [highlightHistory, setHighlightHistory] = useState([]);
  const [studySessions, setStudySessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [storageReady, setStorageReady] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [profile, setProfile] = useState(loadProfile);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [activeSubject, setActiveSubject] = useState('All');
  const [editingId, setEditingId] = useState(null);
  const [syncCode, setSyncCode] = useState('');
  const [restoreMessage, setRestoreMessage] = useState('');
  const [fileInputKey, setFileInputKey] = useState(0);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem(THEME_KEY) === 'true');
  const [remindersEnabled, setRemindersEnabled] = useState(() => localStorage.getItem(REMINDERS_KEY) === 'true');
  const [scannerFile, setScannerFile] = useState(null);
  const [scannerText, setScannerText] = useState('');
  const [selectedText, setSelectedText] = useState('');
  const [scannerSubject, setScannerSubject] = useState('Scanned Notes');
  const [explanationMode, setExplanationMode] = useState('beginner');
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches);
  const [backendUser, setBackendUser] = useState(null);
  const [backendPassword, setBackendPassword] = useState('');
  const [backendBusy, setBackendBusy] = useState(false);
  const [backendHydrated, setBackendHydrated] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [backendLastSyncedAt, setBackendLastSyncedAt] = useState('');
  const skipNextAutoSyncRef = useRef(false);
  const explanation = useMemo(() => generateMockExplanation(selectedText, explanationMode), [selectedText, explanationMode]);

  useEffect(() => {
    let mounted = true;

    Promise.all([loadSavedTopics(), loadSavedHighlights(), loadSavedSessions()]).then(([savedTopics, savedHighlights, savedSessions]) => {
      if (!mounted) return;
      setTopics(savedTopics);
      setHighlightHistory(savedHighlights);
      setStudySessions(savedSessions);
      setStorageReady(true);
    });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !storageReady) return;

    getCurrentUser()
      .then((user) => {
        if (user) {
          setBackendUser(user);
          setProfile((current) => ({
            ...current,
            email: current.email || user.email || '',
            signedIn: true,
          }));
          hydrateFromSupabase(user, { silent: true });
        }
      })
      .catch(() => {
        // The local-first app still works when there is no active Supabase session.
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageReady]);

  useEffect(() => {
    if (!storageReady || !backendUser || !backendHydrated || !autoSyncEnabled || !isOnline) return undefined;
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return undefined;
    }

    const timer = window.setTimeout(async () => {
      try {
        await replaceStudyData({
          topics,
          highlights: highlightHistory,
          sessions: studySessions,
          userId: backendUser.id,
        });
        await saveProfile(profile, backendUser.id);
        setBackendLastSyncedAt(new Date().toISOString());
      } catch (error) {
        setRestoreMessage(error.message || 'Live Supabase sync failed.');
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    autoSyncEnabled,
    backendHydrated,
    backendUser,
    highlightHistory,
    isOnline,
    profile,
    storageReady,
    studySessions,
    topics,
  ]);

  useEffect(() => {
    if (!storageReady) return;

    setDbRecord(TOPICS_RECORD_KEY, topics)
      .then(() => {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // Clearing the old oversized cache is best effort only.
        }
      })
      .catch((error) => {
        setRestoreMessage(
          error?.name === 'QuotaExceededError'
            ? 'Storage is full. Export a backup, then remove large attachments or browser site data.'
            : 'Could not save changes locally. Export a backup before closing the app.'
        );
      });
  }, [storageReady, topics]);

  useEffect(() => {
    if (!storageReady) return;

    setDbRecord(HIGHLIGHTS_RECORD_KEY, highlightHistory).catch(() => {
      setRestoreMessage('Could not save highlight history locally.');
    });
  }, [highlightHistory, storageReady]);

  useEffect(() => {
    if (!storageReady) return;

    setDbRecord(SESSIONS_RECORD_KEY, studySessions).catch(() => {
      setRestoreMessage('Could not save study session history locally.');
    });
  }, [storageReady, studySessions]);

  useEffect(() => {
    localStorage.setItem(THEME_KEY, String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem(REMINDERS_KEY, String(remindersEnabled));
  }, [remindersEnabled]);

  useEffect(() => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    if (!restoreMessage) return undefined;
    const timer = window.setTimeout(() => setRestoreMessage(''), 5200);
    return () => window.clearTimeout(timer);
  }, [restoreMessage]);

  useEffect(() => {
    const captureInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event);
    };
    const markInstalled = () => {
      setIsStandalone(true);
      setDeferredInstallPrompt(null);
      setRestoreMessage('App installed. You can open it from your device like a normal app.');
    };

    window.addEventListener('beforeinstallprompt', captureInstallPrompt);
    window.addEventListener('appinstalled', markInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt);
      window.removeEventListener('appinstalled', markInstalled);
    };
  }, []);

  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  useEffect(() => {
    if (!remindersEnabled || !('Notification' in window) || Notification.permission !== 'granted') return undefined;

    const remind = () => {
      const dueTopics = topics.filter((topic) => isDue(topic.nextReviewDate) && topic.status !== 'Understood');
      if (dueTopics.length > 0) {
        new Notification("I DON'T GET IT", {
          body: `${dueTopics.length} topic${dueTopics.length === 1 ? ' is' : 's are'} due for review.`,
        });
      }
    };

    const timer = window.setInterval(remind, 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [remindersEnabled, topics]);

  const subjects = useMemo(() => {
    return ['All', ...Array.from(new Set(topics.map((topic) => topic.subject).filter(Boolean))).sort()];
  }, [topics]);

  const filteredTopics = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return topics
      .filter((topic) => statusFilter === 'All' || topic.status === statusFilter)
      .filter((topic) => activeSubject === 'All' || topic.subject === activeSubject)
      .filter((topic) => {
        if (!normalizedQuery) return true;
        return [
          topic.title,
          topic.subject,
          topic.description,
          topic.tags.join(' '),
          topic.attachments.map((attachment) => attachment.name).join(' '),
        ]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery);
      })
      .sort((a, b) => {
        if (isDue(a.nextReviewDate) !== isDue(b.nextReviewDate)) {
          return isDue(a.nextReviewDate) ? -1 : 1;
        }
        return new Date(a.nextReviewDate) - new Date(b.nextReviewDate);
      });
  }, [activeSubject, query, statusFilter, topics]);

  const stats = useMemo(() => {
    const dueCount = topics.filter((topic) => isDue(topic.nextReviewDate) && topic.status !== 'Understood').length;
    const weakCount = topics.filter((topic) => topic.confidenceLevel <= 2 || topic.difficultyLevel >= 4).length;
    const attachmentCount = topics.reduce((sum, topic) => sum + topic.attachments.length, 0);
    const averageConfidence = topics.length
      ? Math.round((topics.reduce((sum, topic) => sum + Number(topic.confidenceLevel), 0) / topics.length) * 10) / 10
      : 0;

    return {
      total: topics.length,
      dueCount,
      weakCount,
      attachmentCount,
      averageConfidence,
    };
  }, [topics]);

  const insights = useMemo(() => {
    const weakTopics = topics.filter((topic) => topic.confidenceLevel <= 2 || topic.difficultyLevel >= 4);
    const weakSubjectCounts = countBy(weakTopics, (topic) => topic.subject);
    const highlightSubjectCounts = countBy(highlightHistory, (item) => item.subject);
    const combinedCounts = { ...weakSubjectCounts };

    Object.entries(highlightSubjectCounts).forEach(([subject, count]) => {
      combinedCounts[subject] = (combinedCounts[subject] || 0) + count;
    });

    const topSubject = topEntry(combinedCounts);
    const latestSession = activeSession || studySessions[0];
    const recentSessions = [activeSession, ...studySessions].filter(Boolean).slice(0, 4);
    const totalRecentConfusions = recentSessions.reduce((sum, session) => sum + (session.confusionCount || 0), 0);
    const totalRecentFocusBreaks = recentSessions.reduce((sum, session) => sum + (session.focusBreaks || 0), 0);
    const averageConfusions = recentSessions.length ? Math.round((totalRecentConfusions / recentSessions.length) * 10) / 10 : 0;

    return {
      weakTopic: topSubject ? `${topSubject[0]} (${topSubject[1]} signals)` : 'No weak pattern yet',
      pattern:
        totalRecentConfusions >= 3
          ? `Confusion is clustering during recent sessions: ${averageConfusions} moments per session.`
          : highlightHistory.length
            ? 'You are collecting enough highlights to start spotting patterns.'
            : 'Highlight confusing parts while studying to unlock pattern insights.',
      focus:
        totalRecentFocusBreaks > 0
          ? `${totalRecentFocusBreaks} focus issue${totalRecentFocusBreaks === 1 ? '' : 's'} logged recently. Shorter review blocks may help.`
          : latestSession
            ? 'No focus breaks logged in the latest session.'
            : 'Start a study session to track focus issues.',
      review:
        topSubject
          ? `Review suggestion: spend 15 minutes on ${topSubject[0]}, then explain one saved highlight out loud.`
          : 'Review suggestion: add one highlight, save it as a topic, then review it tomorrow.',
    };
  }, [activeSession, highlightHistory, studySessions, topics]);

  const libraryItems = useMemo(() => {
    return topics
      .filter((topic) => topic.attachments.length > 0 || topic.description)
      .map((topic) => ({
        id: topic.id,
        title: topic.title,
        subject: topic.subject,
        attachmentCount: topic.attachments.length,
        updatedAt: topic.updatedAt,
        status: topic.status,
      }))
      .slice(0, 8);
  }, [topics]);

  const reviewTasks = useMemo(() => {
    const dueTopics = topics.filter((topic) => isDue(topic.nextReviewDate) && topic.status !== 'Understood');
    const weakTopics = topics.filter((topic) => topic.confidenceLevel <= 2 || topic.difficultyLevel >= 4);
    const tasks = [
      ...dueTopics.slice(0, 3).map((topic) => ({
        id: `due-${topic.id}`,
        title: `Review ${topic.title}`,
        detail: `Due now in ${topic.subject}. Try a 10-minute recall check.`,
      })),
      ...weakTopics.slice(0, 2).map((topic) => ({
        id: `weak-${topic.id}`,
        title: `Rebuild ${topic.title}`,
        detail: `Confidence is ${topic.confidenceLevel}/5. Save one simpler explanation after studying.`,
      })),
    ];

    return tasks.length
      ? tasks
      : [
          {
            id: 'starter-review',
            title: 'Create your first review task',
            detail: 'Highlight a confusing note, save it as a topic, then come back tomorrow.',
          },
        ];
  }, [topics]);

  const trendBars = useMemo(() => {
    const completed = studySessions.slice(0, 5).reverse();
    const live = activeSession
      ? [
          {
            ...activeSession,
            durationMinutes: minutesBetween(activeSession.startedAt, new Date().toISOString()),
            subject: `${activeSession.subject} live`,
          },
        ]
      : [];
    const sessions = [...completed, ...live];

    if (sessions.length === 0) {
      return [{ id: 'empty', label: 'Start', confusions: 0, minutes: 0, focusBreaks: 0 }];
    }

    return sessions.map((session, index) => ({
      id: session.id || `session-${index}`,
      label: session.subject || `Session ${index + 1}`,
      confusions: session.confusionCount || 0,
      minutes: session.durationMinutes || 0,
      focusBreaks: session.focusBreaks || 0,
    }));
  }, [activeSession, studySessions]);

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateProfile(field, value) {
    setProfile((current) => ({ ...current, [field]: value }));
  }

  async function hydrateFromSupabase(user, options = {}) {
    if (!user) return;

    try {
      setBackendBusy(true);
      const data = await loadStudyData(user.id);
      const hasBackendData = data.topics.length > 0 || data.highlights.length > 0 || data.sessions.length > 0;

      if (hasBackendData) {
        skipNextAutoSyncRef.current = true;
        setTopics(data.topics);
        setHighlightHistory(data.highlights);
        setStudySessions(data.sessions);
        resetForm();
        setBackendLastSyncedAt(new Date().toISOString());
        if (!options.silent) setRestoreMessage('Live Supabase data loaded into the app.');
      } else {
        await replaceStudyData({ topics, highlights: highlightHistory, sessions: studySessions, userId: user.id });
        await saveProfile(profile, user.id);
        setBackendLastSyncedAt(new Date().toISOString());
        if (!options.silent) setRestoreMessage('Supabase connected. Local data was uploaded as the starting backend copy.');
      }

      setBackendHydrated(true);
    } catch (error) {
      setRestoreMessage(error.message || 'Could not connect live Supabase data.');
    } finally {
      setBackendBusy(false);
    }
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfile((current) => ({ ...current, signedIn: true }));
    setRestoreMessage(
      isSupabaseConfigured
        ? 'Profile saved locally. Use Login or Sign Up to connect Supabase.'
        : `Welcome, ${profile.name || 'Student'}. Your local dashboard is ready.`
    );
  }

  async function authenticateWithSupabase(mode) {
    if (isSupabaseConfigured && profile.email && backendPassword) {
      try {
        setBackendBusy(true);
        const metadata = {
          name: profile.name,
          course: profile.course,
          yearLevel: profile.yearLevel,
          goals: profile.goals,
        };
        const user =
          mode === 'register'
            ? await signUpWithEmail(profile.email, backendPassword, metadata)
            : await signInWithEmail(profile.email, backendPassword);

        setBackendUser(user);
        setProfile((current) => ({ ...current, signedIn: true }));
        if (user) await saveProfile(profile, user.id);
        if (user) await hydrateFromSupabase(user, { silent: true });
        setRestoreMessage(
          mode === 'register'
            ? 'Supabase account created and stored in the profiles table. Check your email if confirmation is enabled.'
            : `Welcome back, ${profile.name || 'Student'}. Live Supabase data is connected.`
        );
      } catch (error) {
        setRestoreMessage(error.message || 'Supabase authentication failed.');
      } finally {
        setBackendBusy(false);
      }
      return;
    }

    setRestoreMessage('Enter an email and password before using Supabase auth.');
  }

  async function signOutProfile() {
    if (backendUser) {
      try {
        await signOut();
      } catch {
        // Local sign-out should still complete if the network is unavailable.
      }
    }
    setProfile((current) => ({ ...current, signedIn: false }));
    setBackendUser(null);
    setBackendHydrated(false);
    setBackendPassword('');
    setRestoreMessage('Signed out. Your offline study data is still saved on this device.');
  }

  async function pushToSupabase() {
    if (!isSupabaseConfigured) {
      setRestoreMessage('Add Supabase environment variables first, then restart the dev server.');
      return;
    }
    if (!backendUser) {
      setRestoreMessage('Log in with Supabase before syncing study data.');
      return;
    }

    try {
      setBackendBusy(true);
      await saveProfile(profile, backendUser.id);
      await replaceStudyData({ topics, highlights: highlightHistory, sessions: studySessions, userId: backendUser.id });
      setBackendHydrated(true);
      setBackendLastSyncedAt(new Date().toISOString());
      setRestoreMessage('Synced local study data to Supabase.');
    } catch (error) {
      setRestoreMessage(error.message || 'Could not sync to Supabase.');
    } finally {
      setBackendBusy(false);
    }
  }

  async function pullFromSupabase() {
    if (!isSupabaseConfigured) {
      setRestoreMessage('Add Supabase environment variables first, then restart the dev server.');
      return;
    }
    if (!backendUser) {
      setRestoreMessage('Log in with Supabase before loading backend data.');
      return;
    }

    try {
      await hydrateFromSupabase(backendUser);
    } catch (error) {
      setRestoreMessage(error.message || 'Could not load Supabase data.');
    } finally {
      setBackendBusy(false);
    }
  }

  async function attachFiles(files) {
    const attachments = await Promise.all(Array.from(files).map(fileToAttachment));
    setForm((current) => ({ ...current, attachments: [...current.attachments, ...attachments] }));
  }

  function removeDraftAttachment(attachmentId) {
    setForm((current) => ({
      ...current,
      attachments: current.attachments.filter((attachment) => attachment.id !== attachmentId),
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setFileInputKey((key) => key + 1);
  }

  function saveTopic(event) {
    event.preventDefault();

    const trimmedTitle = form.title.trim();
    const trimmedSubject = form.subject.trim();
    if (!trimmedTitle || !trimmedSubject) return;

    const confidenceLevel = clampNumber(form.confidenceLevel, 1, 5);
    const difficultyLevel = clampNumber(form.difficultyLevel, 1, 5);
    const now = new Date().toISOString();
    const topicFields = {
      subject: trimmedSubject,
      title: trimmedTitle,
      description: form.description.trim(),
      difficultyLevel,
      priority: form.priority,
      status: form.status,
      confidenceLevel,
      tags: form.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      attachments: form.attachments,
      updatedAt: now,
      nextReviewDate: getNextReviewDate(confidenceLevel),
    };

    if (editingId) {
      setTopics((current) => current.map((topic) => (topic.id === editingId ? { ...topic, ...topicFields } : topic)));
    } else {
      setTopics((current) => [
        {
          id: createId(),
          ...topicFields,
          createdAt: now,
          reviewCount: 0,
        },
        ...current,
      ]);
    }

    resetForm();
  }

  function editTopic(topic) {
    setEditingId(topic.id);
    setForm({
      subject: topic.subject,
      title: topic.title,
      description: topic.description,
      difficultyLevel: topic.difficultyLevel,
      priority: topic.priority,
      status: topic.status,
      confidenceLevel: topic.confidenceLevel,
      tags: topic.tags.join(', '),
      attachments: topic.attachments,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function reviewTopic(topicId, confidenceLevel) {
    setTopics((current) =>
      current.map((topic) => {
        if (topic.id !== topicId) return topic;
        const nextStatus = confidenceLevel >= 4 ? 'Improving' : 'Needs review';
        return {
          ...topic,
          confidenceLevel,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
          nextReviewDate: getNextReviewDate(confidenceLevel),
          reviewCount: topic.reviewCount + 1,
        };
      })
    );
  }

  function resolveTopic(topicId) {
    setTopics((current) =>
      current.map((topic) =>
        topic.id === topicId
          ? {
              ...topic,
              status: 'Understood',
              confidenceLevel: 5,
              updatedAt: new Date().toISOString(),
              nextReviewDate: getNextReviewDate(5),
            }
          : topic
      )
    );
  }

  function deleteTopic(topicId) {
    setTopics((current) => current.filter((topic) => topic.id !== topicId));
    if (editingId === topicId) resetForm();
  }

  async function importFiles(files) {
    const importedTopics = await Promise.all(
      Array.from(files).map(async (file) => {
        const now = new Date().toISOString();
        const isText = file.type.startsWith('text/') || /\.(md|txt|csv)$/i.test(file.name);
        const description = isText ? await readFileAsText(file) : `Imported file: ${file.name}`;
        const attachment = await fileToAttachment(file);

        return {
          id: createId(),
          subject: 'Imported',
          title: file.name.replace(/\.[^/.]+$/, ''),
          description,
          difficultyLevel: 3,
          priority: 'Medium',
          status: 'Learning',
          confidenceLevel: 2,
          tags: ['imported', file.type.split('/')[0] || 'file'],
          attachments: [attachment],
          createdAt: now,
          updatedAt: now,
          nextReviewDate: getNextReviewDate(2),
          reviewCount: 0,
        };
      })
    );
    setTopics((current) => [...importedTopics, ...current]);
    setRestoreMessage(`Imported ${importedTopics.length} file${importedTopics.length === 1 ? '' : 's'}.`);
  }

  async function openScannerFile(file) {
    if (!file) return;

    const attachment = await fileToAttachment(file);
    const isText = file.type.startsWith('text/') || /\.(md|txt|csv)$/i.test(file.name);
    const text = isText
      ? await readFileAsText(file)
      : `Opened ${file.name}. Browser-only PDF/image text extraction is not enabled yet, so paste or type the confusing part below after viewing the file.`;

    setScannerFile(attachment);
    setScannerText(text);
    setSelectedText(isText ? firstSentence(text) : '');
    setRestoreMessage(isText ? `Opened ${file.name} in the scanner.` : `Opened ${file.name}. Add a highlighted excerpt manually.`);
  }

  function captureSelection(event) {
    const start = event.target.selectionStart;
    const end = event.target.selectionEnd;
    const selected = event.target.value.slice(start, end);
    if (selected.trim()) setSelectedText(selected);
  }

  function saveHighlightToHistory() {
    const excerpt = cleanExcerpt(selectedText);
    if (!excerpt) return;

    const item = {
      id: createId(),
      excerpt,
      fileName: scannerFile?.name || 'Manual note',
      subject: scannerSubject.trim() || 'Scanned Notes',
      explanation,
      createdAt: new Date().toISOString(),
    };

    setHighlightHistory((current) => [item, ...current].slice(0, 30));
    setActiveSession((current) =>
      current
        ? {
            ...current,
            confusionCount: current.confusionCount + 1,
            highlights: [item.id, ...(current.highlights || [])].slice(0, 50),
            lastConfusionAt: item.createdAt,
          }
        : current
    );
    setRestoreMessage('Highlight saved to history.');
  }

  function saveHighlightAsTopic() {
    const excerpt = cleanExcerpt(selectedText);
    if (!excerpt) return;

    const now = new Date().toISOString();
    const topic = {
      id: createId(),
      subject: scannerSubject.trim() || 'Scanned Notes',
      title: trimWords(excerpt, 9),
      description: [
        `Highlighted confusion: ${excerpt}`,
        `Summary: ${explanation.summary}`,
        `Key idea: ${explanation.keyIdea}`,
        `Example: ${explanation.example}`,
        `Questions: ${explanation.questions.join(' | ')}`,
      ].join('\n\n'),
      difficultyLevel: 3,
      priority: 'High',
      status: 'Needs review',
      confidenceLevel: 2,
      tags: ['scanner', 'highlight'],
      attachments: scannerFile ? [scannerFile] : [],
      createdAt: now,
      updatedAt: now,
      nextReviewDate: getNextReviewDate(2),
      reviewCount: 0,
    };

    setTopics((current) => [topic, ...current]);
    saveHighlightToHistory();
    setRestoreMessage('Highlight saved as a review topic.');
  }

  function exportCsv() {
    downloadFile('idontgetit-topics.csv', topicsToCsv(topics), 'text/csv;charset=utf-8');
  }

  function exportBackup() {
    const payload = JSON.stringify(
      { version: 3, exportedAt: new Date().toISOString(), topics, highlights: highlightHistory, sessions: studySessions },
      null,
      2
    );
    downloadFile('idontgetit-backup.json', payload, 'application/json;charset=utf-8');
  }

  async function restoreBackup(file) {
    try {
      const payload = JSON.parse(await readFileAsText(file));
      if (!Array.isArray(payload.topics)) throw new Error('Backup does not contain topics.');
      setTopics(payload.topics.map(normalizeTopic));
      setHighlightHistory(Array.isArray(payload.highlights) ? payload.highlights : []);
      setStudySessions(Array.isArray(payload.sessions) ? payload.sessions : []);
      resetForm();
      setRestoreMessage(`Restored ${payload.topics.length} topic${payload.topics.length === 1 ? '' : 's'}.`);
    } catch (error) {
      setRestoreMessage(error.message || 'Could not restore that backup.');
    }
  }

  function generateSyncCode() {
    try {
      setSyncCode(
        encodeSyncCode({
          version: 3,
          exportedAt: new Date().toISOString(),
          topics,
          highlights: highlightHistory,
          sessions: studySessions,
        })
      );
      setRestoreMessage('Sync code generated. Paste it into another device to restore the same data.');
    } catch {
      setRestoreMessage('Sync code is too large. Use JSON backup for large attachments.');
    }
  }

  function restoreSyncCode() {
    try {
      const payload = decodeSyncCode(syncCode);
      if (!Array.isArray(payload.topics)) throw new Error('Sync code does not contain topics.');
      setTopics(payload.topics.map(normalizeTopic));
      setHighlightHistory(Array.isArray(payload.highlights) ? payload.highlights : []);
      setStudySessions(Array.isArray(payload.sessions) ? payload.sessions : []);
      resetForm();
      setRestoreMessage(`Synced ${payload.topics.length} topic${payload.topics.length === 1 ? '' : 's'} from code.`);
    } catch {
      setRestoreMessage('That sync code could not be read.');
    }
  }

  async function enableReminders() {
    if (!('Notification' in window)) {
      setRestoreMessage('This browser does not support notifications.');
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setRemindersEnabled(true);
      setRestoreMessage('Reminders enabled. The app can notify you while it is open.');
    } else {
      setRestoreMessage('Notifications were not allowed by the browser.');
    }
  }

  function sendReminderNow() {
    const dueTopics = topics.filter((topic) => isDue(topic.nextReviewDate) && topic.status !== 'Understood');
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification("I DON'T GET IT", {
        body: dueTopics.length
          ? `${dueTopics.length} topic${dueTopics.length === 1 ? ' is' : 's are'} due for review.`
          : 'No topics are due right now.',
      });
    } else {
      setRestoreMessage(dueTopics.length ? `${dueTopics.length} topics are due for review.` : 'No topics are due right now.');
    }
  }

  async function installApp() {
    if (!deferredInstallPrompt) {
      setRestoreMessage(isStandalone ? 'The app is already installed.' : 'Install is available after the browser prepares the PWA prompt.');
      return;
    }

    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
    setRestoreMessage(choice.outcome === 'accepted' ? 'Install started.' : 'Install dismissed.');
  }

  function startStudySession() {
    setActiveSession({
      id: createId(),
      subject: scannerSubject.trim() || (activeSubject !== 'All' ? activeSubject : 'General study'),
      startedAt: new Date().toISOString(),
      confusionCount: 0,
      focusBreaks: 0,
      highlights: [],
    });
    setRestoreMessage('Study session started. Saved highlights will count as confusion moments.');
  }

  function finishStudySession() {
    if (!activeSession) return;

    const endedAt = new Date().toISOString();
    const completedSession = {
      ...activeSession,
      endedAt,
      durationMinutes: minutesBetween(activeSession.startedAt, endedAt),
    };

    setStudySessions((current) => [completedSession, ...current].slice(0, 40));
    setActiveSession(null);
    setRestoreMessage(
      `Session saved: ${completedSession.durationMinutes} minutes, ${completedSession.confusionCount} confusion moments.`
    );
  }

  function logFocusIssue() {
    if (!activeSession) {
      setRestoreMessage('Start a study session before logging focus issues.');
      return;
    }

    setActiveSession((current) => ({
      ...current,
      focusBreaks: current.focusBreaks + 1,
    }));
    setRestoreMessage('Focus issue logged for this study session.');
  }

  return (
    <main className={`app-shell ${darkMode ? 'dark-mode' : ''}`} id="top">
      <header className="app-nav">
        <a href="#top" className="brand-mark">I DON'T GET IT</a>
        <nav aria-label="Primary navigation">
          {[
            ['Dashboard', '#dashboard'],
            ['Study Mode', '#study-mode'],
            ['Confusion Log', '#confusion-log'],
            ['Insights', '#insights'],
            ['AI Panel', '#ai-panel'],
            ['Profile', '#profile'],
          ].map(([label, href]) => (
            <a href={href} key={href}>{label}</a>
          ))}
        </nav>
        <span className={profile.signedIn ? 'account-pill active' : 'account-pill'}>
          {backendUser ? 'Supabase' : profile.signedIn ? profile.name || 'Student' : 'Guest'}
        </span>
      </header>

      <section className="hero-section" aria-labelledby="app-title">
        <div>
          <p className="eyebrow">Local-first study tracker</p>
          <h1 id="app-title">I DON'T GET IT</h1>
          <p className="hero-copy">
            Upload notes, highlight confusing parts, get simple explanations, and turn every
            study-session struggle into personalized review suggestions.
          </p>
          <div className="hero-actions">
            <a href="#study-mode">Open Study Mode</a>
            <a href="#tracker">Add confusion log</a>
            <button onClick={installApp} type="button" disabled={isStandalone}>
              {isStandalone ? 'Installed' : 'Install app'}
            </button>
          </div>
        </div>
        <div className="review-card" aria-label="Today review summary">
          <span className="review-number">{stats.dueCount}</span>
          <span className="review-label">due for review</span>
        </div>
      </section>

      <section className="dashboard-panel" id="dashboard" aria-labelledby="dashboard-title">
        <div className="section-heading">
          <p className="eyebrow">Dashboard</p>
          <h2 id="dashboard-title">Stats view</h2>
        </div>
        <div className="stats-grid" aria-label="Study tracker statistics">
          <StatCard label="Tracked topics" value={stats.total} />
          <StatCard label="Weak areas" value={stats.weakCount} />
          <StatCard label="Avg confidence" value={`${stats.averageConfidence}/5`} />
          <StatCard label="Attachments" value={stats.attachmentCount} />
        </div>
      </section>

      <section className="auth-panel" id="profile" aria-labelledby="profile-title">
        <form className="profile-form" onSubmit={handleProfileSubmit}>
          <div className="section-heading">
            <p className="eyebrow">{isSupabaseConfigured ? 'Supabase backend' : 'Local profile'}</p>
            <h2 id="profile-title">{profile.signedIn ? 'Profile and goals' : 'Login or register'}</h2>
          </div>

          <div className="profile-grid">
            <label>
              Name
              <input value={profile.name} onChange={(event) => updateProfile('name', event.target.value)} />
            </label>
            <label>
              Email
              <input value={profile.email} onChange={(event) => updateProfile('email', event.target.value)} type="email" />
            </label>
            <label>
              Course / program
              <input value={profile.course} onChange={(event) => updateProfile('course', event.target.value)} />
            </label>
            <label>
              Year level
              <input value={profile.yearLevel} onChange={(event) => updateProfile('yearLevel', event.target.value)} />
            </label>
          </div>

          <label>
            Study goals
            <textarea value={profile.goals} onChange={(event) => updateProfile('goals', event.target.value)} rows="3" />
          </label>

          {isSupabaseConfigured ? (
            <div className="backend-auth-grid">
              <label>
                Password
                <input
                  autoComplete="current-password"
                  onChange={(event) => setBackendPassword(event.target.value)}
                  placeholder="Supabase auth password"
                  type="password"
                  value={backendPassword}
                />
              </label>
              <div className="auth-action-card">
                <button disabled={backendBusy} onClick={() => authenticateWithSupabase('login')} type="button">
                  Login
                </button>
                <button disabled={backendBusy} onClick={() => authenticateWithSupabase('register')} type="button">
                  Sign Up
                </button>
              </div>
              <div className="backend-status-card">
                <span>{backendUser ? 'Live Supabase connected' : 'Not connected'}</span>
                <small>
                  {backendUser?.email ||
                    'Use email and password to sync backend data.'}
                </small>
                {backendLastSyncedAt && <small>Last sync {formatDate(backendLastSyncedAt)}</small>}
              </div>
            </div>
          ) : (
            <p className="backend-note">Supabase is not configured yet. Copy `.env.example` to `.env.local`, add your project URL and anon key, then restart the dev server.</p>
          )}

          <div className="tool-actions">
            <button disabled={backendBusy} type="submit">
              {profile.signedIn ? 'Save profile' : 'Save local profile'}
            </button>
            {profile.signedIn && <button onClick={signOutProfile} type="button">Sign out</button>}
          </div>
        </form>
      </section>

      <section className="tool-panel" aria-label="Data and app tools">
        <div className="tool-card">
          <h2>Files</h2>
          <label className="file-button">
            Import notes, PDFs, images
            <input
              accept=".txt,.md,.csv,.pdf,image/*"
              multiple
              onChange={(event) => importFiles(event.target.files)}
              type="file"
            />
          </label>
        </div>

        <div className="tool-card">
          <h2>Export</h2>
          <div className="tool-actions">
            <button onClick={exportCsv} type="button">CSV</button>
            <button onClick={() => window.print()} type="button">PDF</button>
            <button onClick={exportBackup} type="button">Backup</button>
          </div>
        </div>

        <div className="tool-card">
          <h2>Restore</h2>
          <label className="file-button">
            Restore backup
            <input accept="application/json,.json" onChange={(event) => restoreBackup(event.target.files[0])} type="file" />
          </label>
        </div>

        <div className="tool-card">
          <h2>Sync</h2>
          <div className="tool-actions">
            <button onClick={generateSyncCode} type="button">Create code</button>
            <button onClick={restoreSyncCode} type="button">Use code</button>
          </div>
          <textarea
            aria-label="Sync code"
            className="sync-code"
            onChange={(event) => setSyncCode(event.target.value)}
            placeholder="Paste sync code here"
            rows="2"
            value={syncCode}
          />
        </div>

        <div className="tool-card">
          <h2>Mode</h2>
          <label className="switch-row">
            <input checked={darkMode} onChange={(event) => setDarkMode(event.target.checked)} type="checkbox" />
            Dark mode
          </label>
          <span className={isOnline ? 'status-dot online' : 'status-dot offline'}>
            {isOnline ? 'Online' : 'Offline ready'}
          </span>
        </div>

        <div className="tool-card">
          <h2>Install</h2>
          <button onClick={installApp} type="button" disabled={isStandalone}>
            {isStandalone ? 'Installed' : deferredInstallPrompt ? 'Install app' : 'Install ready soon'}
          </button>
          <span className="tool-hint">Works offline after the first production load.</span>
        </div>

        <div className="tool-card">
          <h2>Supabase</h2>
          <label className="switch-row">
            <input
              checked={autoSyncEnabled}
              disabled={!backendUser}
              onChange={(event) => setAutoSyncEnabled(event.target.checked)}
              type="checkbox"
            />
            Live sync
          </label>
          <div className="tool-actions">
            <button disabled={backendBusy || !backendUser} onClick={pushToSupabase} type="button">Push</button>
            <button disabled={backendBusy || !backendUser} onClick={pullFromSupabase} type="button">Pull</button>
          </div>
          <span className="tool-hint">
            {isSupabaseConfigured
              ? backendUser
                ? backendHydrated
                  ? backendLastSyncedAt
                    ? `Live data synced ${formatDate(backendLastSyncedAt)}`
                    : 'Live data connected'
                  : 'Loading backend data'
                : 'Login to sync'
              : 'Env not set'}
          </span>
        </div>

        <div className="tool-card">
          <h2>Reminders</h2>
          <div className="tool-actions">
            <button onClick={enableReminders} type="button">
              {remindersEnabled ? 'Enabled' : 'Enable'}
            </button>
            <button onClick={sendReminderNow} type="button">Test</button>
          </div>
        </div>
      </section>

      <section className="library-panel" id="library" aria-labelledby="library-title">
        <div className="section-heading">
          <p className="eyebrow">Study library</p>
          <h2 id="library-title">Uploaded notes and tracked materials</h2>
        </div>
        <div className="library-grid">
          {libraryItems.length > 0 ? (
            libraryItems.map((item) => (
              <article key={item.id} className="library-card">
                <span>{item.subject}</span>
                <h3>{item.title}</h3>
                <p>{item.attachmentCount} attachment{item.attachmentCount === 1 ? '' : 's'} - {item.status}</p>
                <small>Updated {formatDate(item.updatedAt)}</small>
              </article>
            ))
          ) : (
            <div className="empty-state">
              <h3>No materials yet</h3>
              <p>Import notes or attach a file to a topic to build your study library.</p>
            </div>
          )}
        </div>
      </section>

      <section className="scanner-panel" id="study-mode" aria-labelledby="scanner-title">
        <div className="section-heading scanner-heading">
          <div>
            <p className="eyebrow">Study Mode</p>
            <h2 id="scanner-title">File, highlight, and explain</h2>
          </div>
          <div className="segmented-control" aria-label="Explanation mode">
            {[
              ['beginner', 'Beginner'],
              ['short', 'Short'],
              ['detailed', 'Detailed'],
            ].map(([mode, label]) => (
              <button
                className={explanationMode === mode ? 'active' : ''}
                key={mode}
                onClick={() => setExplanationMode(mode)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="scanner-grid">
          <div className="scanner-reader">
            <div className="scanner-toolbar">
              <label className="file-button">
                Open PDF, image, or text
                <input
                  accept=".txt,.md,.csv,.pdf,image/*"
                  onChange={(event) => openScannerFile(event.target.files[0])}
                  type="file"
                />
              </label>
              <input
                aria-label="Scanner subject"
                onChange={(event) => setScannerSubject(event.target.value)}
                placeholder="Subject"
                value={scannerSubject}
              />
            </div>

            {scannerFile && (
              <div className="opened-file">
                <span>{scannerFile.name}</span>
                <a href={scannerFile.dataUrl} rel="noreferrer" target="_blank">
                  Open file
                </a>
              </div>
            )}

            <label>
              Notes or extracted text
              <textarea
                className="scanner-text"
                onBlur={captureSelection}
                onChange={(event) => setScannerText(event.target.value)}
                onKeyUp={captureSelection}
                onMouseUp={captureSelection}
                placeholder="Open a text file, paste notes, or type the confusing part here. Select a sentence to explain it."
                rows="12"
                value={scannerText}
              />
            </label>

            <label>
              Highlighted confusing part
              <textarea
                className="highlight-box"
                onChange={(event) => setSelectedText(event.target.value)}
                placeholder="Selected text appears here. You can also paste the confusing part directly."
                rows="4"
                value={selectedText}
              />
            </label>
          </div>

          <aside className="explainer-panel" id="ai-panel" aria-label="Mock AI explanation panel">
            <div className="ai-panel-heading">
              <div>
                <span className="ai-provider">{explanation.provider || 'Mock AI'}</span>
                <h3>AI explanation panel</h3>
              </div>
              <small>Mocked, API-ready</small>
            </div>
            <div className="explain-block">
              <span>Short summary</span>
              <p>{explanation.summary}</p>
            </div>
            <div className="explain-block">
              <span>Key idea</span>
              <p>{explanation.keyIdea}</p>
            </div>
            <div className="explain-block">
              <span>Example</span>
              <p>{explanation.example}</p>
            </div>
            <div className="explain-block">
              <span>Questions</span>
              <ul>
                {explanation.questions.length > 0 ? (
                  explanation.questions.map((question) => <li key={question}>{question}</li>)
                ) : (
                  <li>Select text to generate questions.</li>
                )}
              </ul>
            </div>
            <div className="tool-actions">
              <button onClick={saveHighlightToHistory} type="button">Save highlight</button>
              <button onClick={saveHighlightAsTopic} type="button">Track confusion</button>
            </div>
          </aside>
        </div>

      </section>

      <section className="confusion-log-panel" id="confusion-log" aria-labelledby="confusion-log-title">
        <div className="section-heading">
          <p className="eyebrow">Confusion Log</p>
          <h2 id="confusion-log-title">Saved highlights and explanations</h2>
        </div>
        {highlightHistory.length > 0 ? (
          <div className="confusion-log-list">
            {highlightHistory.map((item) => (
              <article className="confusion-log-card" key={item.id}>
                <div>
                  <span>{item.subject}</span>
                  <h3>{trimWords(item.excerpt, 14)}</h3>
                  <p>{item.explanation?.summary || 'No explanation saved yet.'}</p>
                  <small>{item.fileName} - {formatDate(item.createdAt)}</small>
                </div>
                <button
                  onClick={() => {
                    setSelectedText(item.excerpt);
                    setScannerSubject(item.subject);
                    window.location.hash = 'study-mode';
                  }}
                  type="button"
                >
                  Reopen
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <h3>No confusion moments yet</h3>
            <p>Use Study Mode to select confusing text, generate a mock AI explanation, and save it here.</p>
          </div>
        )}
      </section>

      <section className="insight-panel" id="insights" aria-labelledby="insight-title">
        <div className="section-heading insight-heading">
          <div>
            <p className="eyebrow">Insights Page</p>
            <h2 id="insight-title">Study session signals</h2>
          </div>
          <div className="tool-actions">
            {activeSession ? (
              <button onClick={finishStudySession} type="button">End session</button>
            ) : (
              <button onClick={startStudySession} type="button">Start session</button>
            )}
            <button onClick={logFocusIssue} type="button">Log focus issue</button>
          </div>
        </div>

        <div className="insight-grid">
          <article>
            <span>Weak topic pattern</span>
            <p>{insights.weakTopic}</p>
          </article>
          <article>
            <span>Confusion pattern</span>
            <p>{insights.pattern}</p>
          </article>
          <article>
            <span>Focus signal</span>
            <p>{insights.focus}</p>
          </article>
          <article>
            <span>Review suggestion</span>
            <p>{insights.review}</p>
          </article>
        </div>

        <div className="trend-panel" aria-label="Study time and confusion trend">
          <div className="trend-header">
            <h3>Session trend</h3>
            <span>Confusions, focus issues, and minutes</span>
          </div>
          <div className="trend-bars">
            {trendBars.map((bar) => {
              const maxValue = Math.max(1, ...trendBars.map((item) => Math.max(item.confusions, item.focusBreaks, Math.ceil(item.minutes / 10))));
              return (
                <div className="trend-item" key={bar.id}>
                  <div className="trend-stack">
                    <span
                      className="trend-bar confusion"
                      style={{ height: `${Math.max(8, (bar.confusions / maxValue) * 100)}%` }}
                      title={`${bar.confusions} confusion moments`}
                    />
                    <span
                      className="trend-bar focus"
                      style={{ height: `${Math.max(8, (bar.focusBreaks / maxValue) * 100)}%` }}
                      title={`${bar.focusBreaks} focus issues`}
                    />
                    <span
                      className="trend-bar minutes"
                      style={{ height: `${Math.max(8, (Math.ceil(bar.minutes / 10) / maxValue) * 100)}%` }}
                      title={`${bar.minutes} minutes`}
                    />
                  </div>
                  <strong>{trimWords(bar.label, 3)}</strong>
                </div>
              );
            })}
          </div>
        </div>

        <div className="session-strip">
          <strong>
            {activeSession
              ? `Live session: ${minutesBetween(activeSession.startedAt, new Date().toISOString())} min, ${activeSession.confusionCount} confusion moments, ${activeSession.focusBreaks} focus issues`
              : 'No live session running'}
          </strong>
          {studySessions.slice(0, 3).map((session) => (
            <span key={session.id}>
              {session.subject}: {session.durationMinutes} min, {session.confusionCount} confusions
            </span>
          ))}
        </div>
      </section>

      <section className="review-panel" id="reviews" aria-labelledby="reviews-title">
        <div className="section-heading">
          <p className="eyebrow">Review suggestions</p>
          <h2 id="reviews-title">Mini-review list</h2>
        </div>
        <div className="review-task-grid">
          {reviewTasks.map((task) => (
            <article className="review-task-card" key={task.id}>
              <h3>{task.title}</h3>
              <p>{task.detail}</p>
            </article>
          ))}
        </div>
      </section>

      {restoreMessage && (
        <p className="notice toast" role="status" aria-live="polite">
          {restoreMessage}
        </p>
      )}

      <section className="workspace" id="tracker">
        <form className="topic-form" onSubmit={saveTopic}>
          <div className="section-heading">
            <p className="eyebrow">{editingId ? 'Update confusion log' : 'New confusion log'}</p>
            <h2>{editingId ? 'Edit topic' : 'Add a topic'}</h2>
          </div>

          <label>
            Subject
            <input
              value={form.subject}
              onChange={(event) => updateForm('subject', event.target.value)}
              placeholder="e.g. Biology"
              required
            />
          </label>

          <label>
            Topic
            <input
              value={form.title}
              onChange={(event) => updateForm('title', event.target.value)}
              placeholder="What is not clicking?"
              required
            />
          </label>

          <label>
            Notes
            <textarea
              value={form.description}
              onChange={(event) => updateForm('description', event.target.value)}
              placeholder="Write the stuck point in plain language."
              rows="4"
            />
          </label>

          <div className="form-pair">
            <label>
              Difficulty
              <input
                type="range"
                min="1"
                max="5"
                value={form.difficultyLevel}
                onChange={(event) => updateForm('difficultyLevel', event.target.value)}
              />
              <span>{form.difficultyLevel}/5</span>
            </label>
            <label>
              Confidence
              <input
                type="range"
                min="1"
                max="5"
                value={form.confidenceLevel}
                onChange={(event) => updateForm('confidenceLevel', event.target.value)}
              />
              <span>{form.confidenceLevel}/5</span>
            </label>
          </div>

          <div className="form-pair">
            <label>
              Priority
              <select value={form.priority} onChange={(event) => updateForm('priority', event.target.value)}>
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </label>
            <label>
              Status
              <select value={form.status} onChange={(event) => updateForm('status', event.target.value)}>
                <option>Learning</option>
                <option>Needs review</option>
                <option>Improving</option>
                <option>Understood</option>
              </select>
            </label>
          </div>

          <label>
            Tags
            <input
              value={form.tags}
              onChange={(event) => updateForm('tags', event.target.value)}
              placeholder="exam, chapter 4, formula"
            />
          </label>

          <label className="file-button attach-button">
            Attach notes or screenshots
            <input
              key={fileInputKey}
              accept=".txt,.md,.csv,.pdf,image/*"
              multiple
              onChange={(event) => attachFiles(event.target.files)}
              type="file"
            />
          </label>

          {form.attachments.length > 0 && (
            <div className="attachment-list draft-attachments">
              {form.attachments.map((attachment) => (
                <span key={attachment.id}>
                  {attachment.name}
                  <button onClick={() => removeDraftAttachment(attachment.id)} type="button">Remove</button>
                </span>
              ))}
            </div>
          )}

          <div className="form-actions">
            <button className="primary-action" type="submit">
              {editingId ? 'Save changes' : 'Add topic'}
            </button>
            {editingId && <button onClick={resetForm} type="button">Cancel</button>}
          </div>
        </form>

        <section className="topic-panel" aria-labelledby="queue-title">
          <div className="section-heading queue-heading">
            <div>
              <p className="eyebrow">Review queue</p>
              <h2 id="queue-title">Study focus</h2>
            </div>
            <label className="search-box">
              <span>Search topics, entries, files</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="topic, subject, tag, file"
              />
            </label>
          </div>

          <div className="filters" aria-label="Topic filters">
            {['All', 'Learning', 'Needs review', 'Improving', 'Understood'].map((status) => (
              <button
                className={statusFilter === status ? 'active' : ''}
                key={status}
                onClick={() => setStatusFilter(status)}
                type="button"
              >
                {status}
              </button>
            ))}
          </div>

          <div className="subject-tabs" aria-label="Subject filters">
            {subjects.map((subject) => (
              <button
                className={activeSubject === subject ? 'active' : ''}
                key={subject}
                onClick={() => setActiveSubject(subject)}
                type="button"
              >
                {subject}
              </button>
            ))}
          </div>

          <div className="topic-list">
            {filteredTopics.length === 0 ? (
              <div className="empty-state">
                <h3>No topics found</h3>
                <p>Add a confusing topic or adjust your filters to rebuild the queue.</p>
              </div>
            ) : (
              filteredTopics.map((topic) => (
                <article className="topic-card" key={topic.id}>
                  <div className="topic-card-header">
                    <div>
                      <span className={`priority ${topic.priority.toLowerCase()}`}>{topic.priority}</span>
                      <h3>{topic.title}</h3>
                      <p>{topic.subject}</p>
                    </div>
                    <span className={isDue(topic.nextReviewDate) ? 'due-pill due' : 'due-pill'}>
                      {isDue(topic.nextReviewDate) ? 'Due now' : `Review ${formatDate(topic.nextReviewDate)}`}
                    </span>
                  </div>

                  {topic.description && <p className="topic-notes">{topic.description}</p>}

                  <div className="meter-row">
                    <Meter label="Difficulty" value={topic.difficultyLevel} />
                    <Meter label="Confidence" value={topic.confidenceLevel} />
                  </div>

                  <div className="tag-row">
                    <span>{topic.status}</span>
                    <span>{topic.reviewCount} reviews</span>
                    {topic.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>

                  {topic.attachments.length > 0 && (
                    <div className="attachment-list">
                      {topic.attachments.map((attachment) => (
                        <a href={attachment.dataUrl} key={attachment.id} download={attachment.name}>
                          {attachment.type.startsWith('image/') && <img alt="" src={attachment.dataUrl} />}
                          <span>{attachment.name}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="card-actions" aria-label={`Actions for ${topic.title}`}>
                    <button onClick={() => reviewTopic(topic.id, 2)} type="button">
                      Still stuck
                    </button>
                    <button onClick={() => reviewTopic(topic.id, 4)} type="button">
                      Getting it
                    </button>
                    <button onClick={() => resolveTopic(topic.id)} type="button">
                      Understood
                    </button>
                    <button onClick={() => editTopic(topic)} type="button">
                      Edit
                    </button>
                    <button className="ghost-danger" onClick={() => deleteTopic(topic.id)} type="button">
                      Delete
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </section>
    </main>
  );
}

export default App;
