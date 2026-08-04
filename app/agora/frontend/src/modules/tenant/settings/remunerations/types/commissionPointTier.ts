export interface CommissionPointTier {
  id: number;
  label: string;
  min_points: number;
  max_points: number | null;
  bonus_amount: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type UpsertCommissionPointTierDto = {
  label?: string;
  min_points?: number;
  max_points?: number | null;
  bonus_amount?: number;
  active?: boolean;
};
