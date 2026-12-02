export const DIMENSIONS = [
  'overall', 'attack', 'speed', 'durability', 'intelligence', 'battle_iq', 'hax', 'reality', 'immortality',
] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const DIMENSION_LABELS: Record<Dimension, string> = {
  overall: 'Overall Power',
  attack: 'Combat Ability',
  speed: 'Speed',
  durability: 'Durability',
  intelligence: 'Intelligence',
  battle_iq: 'Battle IQ',
  hax: 'Hax',
  reality: 'Reality Manipulation',
  immortality: 'Immortality',
};

export const DIMENSION_HELP: Record<Dimension, string> = {
  overall: 'Who wins a straight fight under standard conditions.',
  attack: 'Damage output (attack potency).',
  speed: 'Movement and reaction speed.',
  durability: 'What they can survive.',
  intelligence: 'General knowledge and planning.',
  battle_iq: 'Adapting and outthinking opponents mid-fight.',
  hax: 'Rule-breaking abilities: time stop, erasure, instant death.',
  reality: 'Scope of reality, space-time or concept control.',
  immortality: 'How hard they are to keep dead.',
};

/** Power-scale dimensions are on the log Power Index; the rest are 0-100 ratings. */
export const LOG_SCALE: Dimension[] = ['overall', 'attack', 'speed', 'durability'];

export type DimensionScore = {
  mu: number;
  low: number;
  high: number;
  power: number;
  community: number | null;
};

export type Entry = {
  rank: number | null;
  overall: number;
  overall_low: number;
  overall_high: number;
  power_rating: number;
  community_rating: number | null;
  lore_rating: number;
  lore_gap: number | null;
  confidence: number;
  dispute: 'Low' | 'Medium' | 'High';
  tier: string;
  rank_change_7d: number | null;
  n_votes: number;
  dimensions: Record<Dimension, DimensionScore>;
  /** Fan Vote leaderboard: votes only. fan_rank is null until a character has enough votes. */
  fan_mu?: number | null;
  fan_low?: number | null;
  fan_high?: number | null;
  fan_n?: number;
  fan_rank?: number | null;
};

export type Universe = { id: number; slug: string; name: string; cosmology: string };

export type Version = {
  id: number;
  key: string;
  label: string;
  is_default: boolean;
  entry: Entry;
};

export type Character = {
  id: number;
  slug: string;
  name: string;
  universe: Universe;
  is_combatant: boolean;
  image_url: string | null;
  description: string;
  personality: string;
  story: string;
  abilities: string[];
  tags: string[];
  popularity: number | null;
  versions: Version[];
};

export type Roster = {
  characters: Character[];
  universes: Universe[];
  updatedAt: string;
  live: boolean;
};

/** A slim version record handed to client components (vote sampler, editors, pickers). */
export type VersionRef = {
  id: number;
  slug: string;
  name: string;
  label: string;
  universe: string;
  universe_id: number;
  image_url: string | null;
  overall: number;
  sigma: number;
  is_default: boolean;
};

export type Feat = {
  id: number;
  dimension: Dimension;
  description: string;
  source_ref: string;
  source_url: string | null;
  value_index: number | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
};

export type HistoryPoint = { at: string; mu: number; rank: number | null };

export type RankingItem = { version_id: number; position: number; tier: Tier | null };
export const TIERS = ['S+', 'S', 'A', 'B', 'C', 'D'] as const;
export type Tier = (typeof TIERS)[number];

export type Ranking = {
  id: number | string;
  title: string;
  kind: 'ordered' | 'tier';
  visibility: 'private' | 'unlisted' | 'public';
  share_slug: string;
  updated_at: string;
  items: RankingItem[];
  author?: string | null;
  is_owner?: boolean;
};
