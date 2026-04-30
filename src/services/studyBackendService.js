import { isSupabaseConfigured, supabase } from './supabaseClient';

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Add REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

function toTopicRow(topic, userId) {
  return {
    id: topic.id,
    user_id: userId,
    subject: topic.subject,
    title: topic.title,
    description: topic.description,
    difficulty_level: topic.difficultyLevel,
    priority: topic.priority,
    status: topic.status,
    confidence_level: topic.confidenceLevel,
    tags: topic.tags || [],
    attachments: topic.attachments || [],
    next_review_date: topic.nextReviewDate,
    review_count: topic.reviewCount || 0,
    created_at: topic.createdAt,
    updated_at: topic.updatedAt,
  };
}

function fromTopicRow(row) {
  return {
    id: row.id,
    subject: row.subject,
    title: row.title,
    description: row.description || '',
    difficultyLevel: row.difficulty_level,
    priority: row.priority,
    status: row.status,
    confidenceLevel: row.confidence_level,
    tags: row.tags || [],
    attachments: row.attachments || [],
    nextReviewDate: row.next_review_date,
    reviewCount: row.review_count || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toHighlightRow(highlight, userId) {
  return {
    id: highlight.id,
    user_id: userId,
    excerpt: highlight.excerpt,
    file_name: highlight.fileName,
    subject: highlight.subject,
    explanation: highlight.explanation || {},
    created_at: highlight.createdAt,
  };
}

function fromHighlightRow(row) {
  return {
    id: row.id,
    excerpt: row.excerpt,
    fileName: row.file_name,
    subject: row.subject,
    explanation: row.explanation || {},
    createdAt: row.created_at,
  };
}

function toSessionRow(session, userId) {
  return {
    id: session.id,
    user_id: userId,
    subject: session.subject,
    started_at: session.startedAt,
    ended_at: session.endedAt,
    duration_minutes: session.durationMinutes,
    confusion_count: session.confusionCount || 0,
    focus_breaks: session.focusBreaks || 0,
    highlights: session.highlights || [],
    last_confusion_at: session.lastConfusionAt,
  };
}

function fromSessionRow(row) {
  return {
    id: row.id,
    subject: row.subject,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationMinutes: row.duration_minutes,
    confusionCount: row.confusion_count || 0,
    focusBreaks: row.focus_breaks || 0,
    highlights: row.highlights || [],
    lastConfusionAt: row.last_confusion_at,
  };
}

export async function getCurrentUser() {
  const client = requireSupabase();
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  return data.user;
}

export async function signInWithEmail(email, password) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export async function signUpWithEmail(email, password, metadata = {}) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: metadata },
  });
  if (error) throw error;
  return data.user;
}

export async function signOut() {
  const client = requireSupabase();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function saveProfile(profile, userId) {
  const client = requireSupabase();
  const { error } = await client.from('profiles').upsert({
    id: userId,
    name: profile.name,
    email: profile.email,
    course: profile.course,
    year_level: profile.yearLevel,
    goals: profile.goals,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function syncStudyData({ topics, highlights, sessions, userId }) {
  const client = requireSupabase();

  const topicRows = topics.map((topic) => toTopicRow(topic, userId));
  const highlightRows = highlights.map((highlight) => toHighlightRow(highlight, userId));
  const sessionRows = sessions.map((session) => toSessionRow(session, userId));

  if (topicRows.length) {
    const { error } = await client.from('topics').upsert(topicRows);
    if (error) throw error;
  }

  if (highlightRows.length) {
    const { error } = await client.from('confusion_highlights').upsert(highlightRows);
    if (error) throw error;
  }

  if (sessionRows.length) {
    const { error } = await client.from('study_sessions').upsert(sessionRows);
    if (error) throw error;
  }
}

export async function replaceStudyData({ topics, highlights, sessions, userId }) {
  const client = requireSupabase();

  const [topicsDelete, highlightsDelete, sessionsDelete] = await Promise.all([
    client.from('topics').delete().eq('user_id', userId),
    client.from('confusion_highlights').delete().eq('user_id', userId),
    client.from('study_sessions').delete().eq('user_id', userId),
  ]);

  if (topicsDelete.error) throw topicsDelete.error;
  if (highlightsDelete.error) throw highlightsDelete.error;
  if (sessionsDelete.error) throw sessionsDelete.error;

  await syncStudyData({ topics, highlights, sessions, userId });
}

export async function loadStudyData(userId) {
  const client = requireSupabase();
  const [topicsResult, highlightsResult, sessionsResult] = await Promise.all([
    client.from('topics').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
    client.from('confusion_highlights').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    client.from('study_sessions').select('*').eq('user_id', userId).order('started_at', { ascending: false }),
  ]);

  if (topicsResult.error) throw topicsResult.error;
  if (highlightsResult.error) throw highlightsResult.error;
  if (sessionsResult.error) throw sessionsResult.error;

  return {
    topics: topicsResult.data.map(fromTopicRow),
    highlights: highlightsResult.data.map(fromHighlightRow),
    sessions: sessionsResult.data.map(fromSessionRow),
  };
}
