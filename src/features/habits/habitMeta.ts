import {
  BookOpen,
  Briefcase,
  Brain,
  CheckSquare,
  Clock,
  Dumbbell,
  Flame,
  Hash,
  Heart,
  Home,
  Moon,
  Sparkles,
  Sun,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type {
  HabitColor,
  HabitEvaluationType,
  HabitGoalOperator,
  RoutineTime,
} from "../../types/domain";

export const HABIT_CATEGORIES = [
  { name: "Kesehatan", icon: "heart", color: "rose" as HabitColor },
  { name: "Olahraga", icon: "dumbbell", color: "amber" as HabitColor },
  { name: "Belajar", icon: "book", color: "sky" as HabitColor },
  { name: "Kerja", icon: "briefcase", color: "forest" as HabitColor },
  { name: "Mindfulness", icon: "brain", color: "violet" as HabitColor },
  { name: "Keuangan", icon: "wallet", color: "sage" as HabitColor },
  { name: "Rumah", icon: "home", color: "amber" as HabitColor },
  { name: "Umum", icon: "sparkles", color: "sage" as HabitColor },
] as const;

export const HABIT_ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  heart: Heart,
  dumbbell: Dumbbell,
  book: BookOpen,
  briefcase: Briefcase,
  brain: Brain,
  wallet: Wallet,
  home: Home,
  sun: Sun,
  moon: Moon,
  target: Target,
  flame: Flame,
  clock: Clock,
  hash: Hash,
  checklist: CheckSquare,
};

export const HABIT_COLOR_STYLES: Record<
  HabitColor,
  { badge: string; dot: string; active: string; ring: string; label: string }
> = {
  sage: {
    badge: "bg-sage/60 text-forest border-sage-strong/40",
    dot: "bg-sage-strong",
    active: "bg-sage border-[var(--color-sage-strong)] text-forest",
    ring: "ring-sage-strong/40",
    label: "Sage",
  },
  forest: {
    badge: "bg-forest/15 text-forest border-forest/30",
    dot: "bg-forest",
    active: "bg-forest text-cream border-forest",
    ring: "ring-forest/30",
    label: "Forest",
  },
  amber: {
    badge: "bg-amber-100 text-amber-900 border-amber-300",
    dot: "bg-amber-500",
    active: "bg-amber-200 border-amber-500 text-amber-950",
    ring: "ring-amber-400/50",
    label: "Amber",
  },
  sky: {
    badge: "bg-sky-100 text-sky-900 border-sky-300",
    dot: "bg-sky-500",
    active: "bg-sky-200 border-sky-500 text-sky-950",
    ring: "ring-sky-400/50",
    label: "Sky",
  },
  rose: {
    badge: "bg-rose-100 text-rose-900 border-rose-300",
    dot: "bg-rose-500",
    active: "bg-rose-200 border-rose-500 text-rose-950",
    ring: "ring-rose-400/50",
    label: "Rose",
  },
  violet: {
    badge: "bg-violet-100 text-violet-900 border-violet-300",
    dot: "bg-violet-500",
    active: "bg-violet-200 border-violet-500 text-violet-950",
    ring: "ring-violet-400/50",
    label: "Violet",
  },
};

export const EVALUATION_META: Record<
  HabitEvaluationType,
  { label: string; desc: string; icon: LucideIcon }
> = {
  boolean: {
    label: "Ya atau Tidak",
    desc: "Catat apakah kebiasaan berhasil dilakukan hari itu.",
    icon: Target,
  },
  numeric: {
    label: "Nilai Angka",
    desc: "Tetapkan target atau batas angka harian (misal 8 gelas air).",
    icon: Hash,
  },
  timer: {
    label: "Timer / Durasi",
    desc: "Tetapkan target durasi menit harian dengan stopwatch bawaan.",
    icon: Clock,
  },
  checklist: {
    label: "Checklist Sub-item",
    desc: "Evaluasi berdasarkan daftar langkah kecil di dalam habit.",
    icon: CheckSquare,
  },
};

export const OPERATOR_LABELS: Record<HabitGoalOperator, string> = {
  at_least: "Minimal",
  less_than: "Maksimal",
  exact: "Tepat",
};

export const ROUTINES: readonly RoutineTime[] = ["Pagi", "Siang", "Malam"];
export const WEEKDAY_OPTIONS = [
  { value: 1, short: "Sen", label: "Senin" },
  { value: 2, short: "Sel", label: "Selasa" },
  { value: 3, short: "Rab", label: "Rabu" },
  { value: 4, short: "Kam", label: "Kamis" },
  { value: 5, short: "Jum", label: "Jumat" },
  { value: 6, short: "Sab", label: "Sabtu" },
  { value: 7, short: "Min", label: "Minggu" },
] as const;

export function getHabitIcon(name: string): LucideIcon {
  return HABIT_ICONS[name] ?? Sparkles;
}
