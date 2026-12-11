// Mirrors backend/app/schemas.py (API view models). Everything here is already
// computed and formatted by the backend; the UI only renders it.

export type Category = "CAREER_BUILDING" | "SAVINGS" | "HEALTHY_LIFE" | "FAMILY_TIME" | "UNCATEGORIZED";
export type TrackedCategory = Exclude<Category, "UNCATEGORIZED">;
export type Impact = "POSITIVE" | "NEUTRAL" | "NEGATIVE";
export type InputMode = "text" | "voice";
export type Period = "week" | "month";
export type TurnStatus = "ok" | "empty" | "invalid" | "failed";

export interface ActivityView {
  id: string;
  description: string;
  category: Category;
  category_label: string;
  confidence_pct: number;
  impact: Impact;
  metric_label: string | null;
  reason: string;
  day_label: string;
  needs_confirmation: boolean;
  impact_score_pct: number;
  warnings: string[];
}

export interface MessageView {
  id: string;
  role: "user" | "assistant";
  text: string;
  time_label: string;
  input_mode: InputMode | null;
  status: TurnStatus | null;
  activities: ActivityView[];
  warnings: string[];
}

export interface TrendPoint {
  day: string;
  label: string;
  value: number;
}

export interface CategoryStats {
  category: TrackedCategory;
  label: string;
  quadrant: string;
  description: string;
  activity_count: number;
  pending_count: number;
  progress_label: string;
  goal_completion_pct: number;
  consistency_pct: number;
  momentum_score: number;
  trend: TrendPoint[];
  recent: ActivityView[];
}

export interface QuadrantPoint {
  activity_id: string;
  category: TrackedCategory;
  description: string;
  metric_label: string | null;
  day_label: string;
  x: number;
  y: number;
  impact_pct: number;
  consistency_pct: number;
  needs_confirmation: boolean;
}

export interface Goals {
  savings_weekly_amount: number;
  currency: string;
  career_weekly_minutes: number;
  health_weekly_minutes: number;
  family_weekly_minutes: number;
}

export interface Dashboard {
  period: Period;
  period_label: string;
  today_label: string;
  greeting: string;
  overall_momentum: number;
  overall_trend: TrendPoint[];
  total_activities: number;
  pending_count: number;
  pending: ActivityView[];
  uncategorized_count: number;
  categories: CategoryStats[];
  points: QuadrantPoint[];
  goals: Goals;
  rules: { confidence_threshold_pct: number; goal_weight_pct: number; consistency_weight_pct: number; text: string[] };
}

export interface StateResponse {
  gemini_configured: boolean;
  model: string;
  messages: MessageView[];
  dashboard: Dashboard;
}

export interface TurnResponse {
  user_message: MessageView;
  assistant_message: MessageView;
  dashboard: Dashboard;
}
