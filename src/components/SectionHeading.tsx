import { ReactNode } from "react";

export const SectionHeading = ({
  title, subtitle, action,
}: { title: string; subtitle?: string; action?: ReactNode }) => (
  <div className="flex items-end justify-between gap-4 mb-5">
    <div>
      <h2 className="section-heading">{title}</h2>
      {subtitle && <p className="body-text mt-1">{subtitle}</p>}
    </div>
    {action}
  </div>
);
