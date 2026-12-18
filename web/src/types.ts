// The shapes of Garmlink's answers, as far as this page reads them. The server
// sends more; anything not named here is carried along and never looked at.

export interface Activity {
  activity_id?: number | string;
  id?: number | string;
  date?: string;
  sport?: string;
  name?: string;
  distance_mi?: number;
  avg_pace_per_mile?: string;
  avg_hr?: number;
  duration_min?: number;
  feel?: string;
  effort?: number;
  effort_label?: string;
}

// A session in a week, or a finished one today: the plan's line and, once done, what was recorded.
export interface Session extends Activity {
  date?: string;
  planned?: string;
  planned_mi?: number;
  status?: 'to do' | 'done' | 'missed' | 'moved' | string;
  actual?: Activity | null;
  flags?: string[];
}

export interface Week {
  sessions: Session[];
  unplanned: Activity[];
  days_without_a_plan?: string[];
  core_done: number;
  warning?: string;
}

export interface Part {
  session: string;
  sport?: string;
  summary?: string;
  kind?: string;
  distance_mi?: number;
  steps?: (string | Step)[];
}

export interface Step { name: string; amount?: string; note?: string }

export interface Checkin {
  checkin_date: string;
  moment: 'after' | 'morning';
  pain: boolean;
  where?: string;
  side?: string;
}

export interface Recovery {
  recommendation?: 'normal' | 'easy' | 'rest' | 'unknown';
  reasons?: string[];
  sleep?: { last_night?: { hours: number } | null };
  hrv?: { last_night_avg?: number | null; balanced_range?: [number, number] } | null;
}

export interface Today {
  date: string;
  planned?: { session?: string; parts?: Part[] } | null;
  recovery?: Recovery;
  done_today: Session[];
  checkins?: Checkin[];
  last_3_days?: Week;
  conflicts: string[];
  garmin_calendar?: string[];
  tomorrow?: string;
}

export interface PlanDoc { parts: { path: string; markdown: string }[]; markdown?: string }

export interface Volume {
  running_volume: { by_week: Record<string, number>; partial_weeks_not_in_mean?: string[]; mean_miles_per_week: number };
}

export interface Capability {
  vo2max?: number;
  predicted_5k?: string;
  predicted_10k?: string;
  predicted_half_marathon?: string;
  predicted_marathon?: string;
  [key: string]: unknown;
}

export interface Fitness { days: number; longest_mi?: number; next_session_ceiling_mi?: number; capability?: Capability }

export interface GameEvent {
  date: string;
  kind: 'followed' | 'checkin' | 'bonus' | 'foul' | 'record' | 'milestone' | string;
  status?: 'pending' | 'cleared' | 'foul' | string;
  text: string;
  xp: number;
  voided?: number;
  clears?: string;
  evidence?: string[];
}

export interface Milestone { phase: string; milestone: string; measure: string; status: 'earned' | 'next' | 'locked' | string; dropped?: boolean }

export interface Game {
  caught_up: boolean;
  weeks_counted?: number;
  weeks_total?: number;
  level: number;
  to_next: number;
  into_level: number;
  level_size: number;
  recent: GameEvent[];
  pending: GameEvent[];
  this_week: { xp: number; by_source: Record<string, number> };
  milestones: Milestone[];
  records: { run_mi?: { value: number; date: string } };
  rules: { milestone: number; checkin: number };
}

// What preview_session_change and preview_eased_run show before a write.
export interface ChangeView {
  token: string;
  plan: { date: string; was: string; now: string }[];
  garmin?: string;
  log?: { change: string; reason?: string } | null;
  warnings: string[];
  watch?: string;
  had_on_watch?: string;
}

// The keyed reads, and what each holds once it arrives.
export interface Reads {
  plan: PlanDoc;
  today: Today;
  volume: Volume;
  fitness: Fitness;
  sleep: unknown;
  game: Game;
}

// A failure from the page's connection to Garmlink or Claude.
export interface CallError { code: string; message?: string; retryable?: boolean; retryAfterMs?: number }

// The page's sheets and notes.
export interface Change {
  session: string;
  date: string;
  action: 'move' | 'skip';
  reason: string;
  to?: string | null;
  step: 'ask' | 'reading' | 'review' | 'writing';
  error?: string | null;
  view?: ChangeView;
}

export interface SavedNote { title: string; lines: string[]; plain?: boolean }

export interface AnalysisResult { against: string | null; findings: string[]; interpretation: string; suggestion: string | null }

export interface Analysis {
  run: Activity;
  planned?: string;
  planned_mi?: number;
  date: string;
  step: 'reading' | 'asking' | 'shown' | 'failed';
  data: { laps?: unknown; recent?: unknown; past?: unknown };
  error?: string | null;
  result?: AnalysisResult;
  id?: string;
  responded?: 'accepted' | 'dismissed' | 'ignored';
  saveError?: string;
}

export interface Ease {
  session: string;
  date: string;
  reason: string;
  step: 'reading' | 'review' | 'writing' | 'failed';
  view?: ChangeView;
  error?: string | null;
  sent?: boolean;
}

export interface CheckinForm {
  moment: 'after' | 'morning';
  about: string;
  activity_id?: number | string;
  watch?: string | null;
  date: string;
  pain: boolean | null;
  where: string | null;
  side: string | null;
  level: number | null;
  note: string;
  noting: boolean;
  step: 'ask' | 'writing';
  error?: string | null;
}

export type Tab = 'Now' | 'Week' | 'Stats';
