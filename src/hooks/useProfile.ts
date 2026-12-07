import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export type Profile = {
  id: number;
  water_goal_ml: number;
  protein_goal_g: number;
  deficit_goal: number;
  bmr_kcal: number;
  target_weight_kg: number | null;
  sleep_goal_min: number;
  height_cm: number;
};

/**
 * The signed-in user's row. select('*') so it still works before the body-goal columns exist
 * (supabase/sql/2026-12-07_profile_body_goals.sql); missing values fall back to the old defaults.
 */
export async function fetchProfile(): Promise<Profile> {
  const { data, error } = await supabase.from('users').select('*').single();
  if (error) throw error;
  return {
    id: data.id,
    water_goal_ml: Number(data.water_goal_ml ?? 3000),
    protein_goal_g: Number(data.protein_goal_g ?? 130),
    deficit_goal: Number(data.deficit_goal ?? 400),
    bmr_kcal: Number(data.bmr_kcal ?? 1700),
    target_weight_kg: data.target_weight_kg == null ? null : Number(data.target_weight_kg),
    sleep_goal_min: Number(data.sleep_goal_min ?? 420),
    height_cm: Number(data.height_cm ?? 170),
  };
}

export function useProfile() {
  return useQuery({ queryKey: ['profile'], queryFn: fetchProfile, staleTime: 5 * 60_000 });
}
