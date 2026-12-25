export type PlanId = "free";

export type Plan = {
  label: string;
  roomsPerDay: number;
  // 会議が決まってから（決まらなければ最後の締切から）、自動で削除するまでの日数
  keepDays: number;
  maxMembers: number;
  maxIdeasPerMember: number;
  assistPerMember: number;
  // 1つの会議やアカウントだけで、サイト全体の AI の上限を使い切れないようにするための枠
  assistPerRoom: number;
  judgePerRoom: number;
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    label: "無料",
    roomsPerDay: 3,
    keepDays: 90,
    maxMembers: 12,
    maxIdeasPerMember: 5,
    assistPerMember: 5,
    assistPerRoom: 30,
    judgePerRoom: 10,
  },
};

export const DEFAULT_PLAN: PlanId = "free";

export const planOf = (id: string | undefined): Plan => PLANS[(id ?? DEFAULT_PLAN) as PlanId] ?? PLANS[DEFAULT_PLAN];
