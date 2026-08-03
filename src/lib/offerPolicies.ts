export type OfferPolicyType =
  | "one_per_user"
  | "one_per_user_per_day"
  | "max_claims"
  | "minimum_spend"
  | "in_store_only"
  | "staff_confirmation_required"
  | "custom_note";

export type OfferPolicy = {
  id: string;
  label: string;
  type: OfferPolicyType;
  value?: number | null;
  active: boolean;
  created_at: string;
};

export const OFFER_POLICY_TYPE_LABELS: Record<OfferPolicyType, string> = {
  one_per_user: "One per user",
  one_per_user_per_day: "One per user per day",
  max_claims: "Max claims",
  minimum_spend: "Minimum spend",
  in_store_only: "In-store only",
  staff_confirmation_required: "Staff confirmation required",
  custom_note: "Custom note",
};

export const OFFER_POLICY_TYPES = Object.keys(OFFER_POLICY_TYPE_LABELS) as OfferPolicyType[];

export const OFFER_POLICY_TYPES_REQUIRING_VALUE = new Set<OfferPolicyType>([
  "one_per_user",
  "one_per_user_per_day",
  "max_claims",
  "minimum_spend",
]);

export const DEFAULT_OFFER_POLICY_VALUES: Partial<Record<OfferPolicyType, number>> = {
  one_per_user: 1,
  one_per_user_per_day: 1,
};

const EURO = new Intl.NumberFormat("en-MT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function offerPolicyNeedsValue(type: OfferPolicyType) {
  return OFFER_POLICY_TYPES_REQUIRING_VALUE.has(type);
}

export function formatOfferPolicyValue(policy: Pick<OfferPolicy, "type" | "value">) {
  if (!offerPolicyNeedsValue(policy.type) || typeof policy.value !== "number") return null;

  if (policy.type === "minimum_spend") return `Minimum: ${EURO.format(policy.value)}`;
  if (policy.type === "max_claims") return `Total limit: ${policy.value}`;
  if (policy.type === "one_per_user_per_day") return `Daily limit: ${policy.value}`;
  return `Limit: ${policy.value}`;
}

export function normalizeOfferPolicies(value: unknown): OfferPolicy[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((policy) => {
      if (!policy || typeof policy !== "object") return null;
      const next = policy as Partial<OfferPolicy>;

      if (!next.label || typeof next.label !== "string") return null;
      if (!next.type || !OFFER_POLICY_TYPES.includes(next.type)) return null;

      const numericValue = typeof next.value === "number" && Number.isFinite(next.value) ? next.value : null;
      const needsValue = offerPolicyNeedsValue(next.type);

      return {
        id: typeof next.id === "string" && next.id ? next.id : makeOfferPolicyId(),
        label: next.label.slice(0, 120),
        type: next.type,
        value: needsValue ? numericValue : null,
        active: typeof next.active === "boolean" ? next.active : true,
        created_at: typeof next.created_at === "string" && next.created_at ? next.created_at : new Date().toISOString(),
      };
    })
    .filter(Boolean) as OfferPolicy[];
}

export function getActiveOfferPolicies(offer: { offer_policies?: unknown } | null | undefined) {
  return normalizeOfferPolicies(offer?.offer_policies).filter((policy) => policy.active);
}

export function createOfferPolicySummary(policies: OfferPolicy[]) {
  const activePolicies = policies.filter((policy) => policy.active);
  if (!activePolicies.length) return null;

  return activePolicies
    .map((policy) => {
      if (policy.type === "minimum_spend" && typeof policy.value === "number") {
        return `Minimum spend ${EURO.format(policy.value)}`;
      }
      return policy.label.trim();
    })
    .filter(Boolean)
    .map((label) => `${label.replace(/[.!?]+$/, "")}.`)
    .join(" ");
}

type ClaimCount = number | Array<unknown> | null | undefined;

function toClaimCount(value: ClaimCount) {
  if (Array.isArray(value)) return value.length;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return 0;
}

export function canClaimOfferBasedOnPolicies({
  offer,
  existingClaims,
  todayClaims,
  totalClaims,
}: {
  offer: { offer_policies?: unknown } | null | undefined;
  userId?: string | null;
  existingClaims?: ClaimCount;
  todayClaims?: ClaimCount;
  totalClaims?: ClaimCount;
}) {
  const activePolicies = getActiveOfferPolicies(offer);
  const userClaimCount = toClaimCount(existingClaims);
  const userTodayClaimCount = toClaimCount(todayClaims);
  const offerClaimCount = toClaimCount(totalClaims);

  for (const policy of activePolicies) {
    const limit = typeof policy.value === "number" ? policy.value : 1;

    if (policy.type === "one_per_user" && userClaimCount >= limit) {
      return { allowed: false, reason: "This offer can only be claimed once per user." };
    }

    if (policy.type === "one_per_user_per_day" && userTodayClaimCount >= limit) {
      return { allowed: false, reason: "You have reached today's claim limit for this offer." };
    }

    if (policy.type === "max_claims" && offerClaimCount >= limit) {
      return { allowed: false, reason: "This offer has reached its claim limit." };
    }
  }

  // TODO: Connect this helper to offer_claims when the QR claim flow is added.
  // In-store and staff-confirmation policies are currently surfaced to the UI,
  // then enforced operationally by the shop until claim infrastructure exists.
  return { allowed: true, reason: null };
}

export function makeOfferPolicyId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `policy-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
