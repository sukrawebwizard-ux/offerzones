import { privacyPolicySections, PRIVACY_POLICY_VERSION } from "@/lib/privacyPolicy";

export const PrivacyPolicyContent = () => (
  <div className="space-y-5 text-[14px] leading-relaxed text-foreground/82">
    <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4">
      <p className="text-[12px] font-semibold uppercase tracking-normal text-primary">
        Privacy & Data Policy {PRIVACY_POLICY_VERSION}
      </p>
      <p className="mt-2 text-[13px] text-muted-foreground">
        This summary explains how OfferZone handles account, activity, rewards, review, and moderation data.
      </p>
    </div>

    {privacyPolicySections.map((section) => (
      <section key={section.title} className="space-y-2">
        <h3 className="text-[15px] font-semibold text-foreground">{section.title}</h3>
        {section.body.map((paragraph) => (
          <p key={paragraph} className="text-muted-foreground">
            {paragraph}
          </p>
        ))}
      </section>
    ))}
  </div>
);
