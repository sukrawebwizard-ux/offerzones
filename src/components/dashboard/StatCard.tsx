import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Surface = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn("bg-card border border-border rounded-2xl shadow-soft p-5 md:p-6", className)}>{children}</div>
);

interface StatCardProps {
  label: string;
  value: string | number;
  delta?: string;
  positive?: boolean;
  trend?: "positive" | "negative" | "neutral" | "new";
  icon?: React.ComponentType<{ className?: string }>;
}

const getDeltaClassName = (trend: StatCardProps["trend"], positive: boolean) => {
  if (trend === "neutral") return "text-muted-foreground";
  if (trend === "negative") return "text-destructive";
  if (trend === "new" || trend === "positive") return "text-[hsl(var(--success))]";
  return positive ? "text-[hsl(var(--success))]" : "text-destructive";
};

export const StatCard = ({ label, value, delta, positive = true, trend, icon: Icon }: StatCardProps) => (
  <Surface className="hover:shadow-card transition-smooth">
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-[12px] uppercase tracking-wider text-muted-foreground font-medium">{label}</p>
        <p className="mt-2 text-[26px] md:text-[30px] font-bold tracking-tight">{value}</p>
        {delta && (
          <p className={cn("mt-1 text-[12px] font-medium", getDeltaClassName(trend, positive))}>
            {delta}
          </p>
        )}
      </div>
      {Icon && (
        <div className="w-10 h-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center">
          <Icon className="w-5 h-5" />
        </div>
      )}
    </div>
  </Surface>
);

export const SectionTitle = ({ title, action }: { title: string; action?: ReactNode }) => (
  <div className="flex items-center justify-between mb-4">
    <h2 className="text-[16px] md:text-[18px] font-semibold tracking-tight">{title}</h2>
    {action}
  </div>
);
