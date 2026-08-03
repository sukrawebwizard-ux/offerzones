import { ReactNode, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Compass, Home, LockKeyhole, Search, Shield } from "lucide-react";
import { cn } from "@/lib/utils";

type ErrorKind = "403" | "404";

type ErrorAction = {
  label: string;
  to?: string;
  onClick?: () => void;
  icon: ReactNode;
  variant: "primary" | "secondary";
};

type ErrorPageLayoutProps = {
  kind: ErrorKind;
  title: string;
  subtitle: string;
  supportingText: string;
  actions: ErrorAction[];
  documentTitle: string;
};

const actionClassName = (variant: ErrorAction["variant"]) =>
  cn(
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition-smooth",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-soft active:translate-y-0",
    variant === "primary"
      ? "bg-primary text-primary-foreground shadow-soft hover:bg-primary/90"
      : "border border-border/70 bg-card/80 text-foreground hover:bg-secondary",
  );

export const AnimatedErrorIllustration = ({ kind }: { kind: ErrorKind }) => {
  if (kind === "403") {
    return (
      <div className="relative mx-auto grid h-24 w-24 place-items-center">
        <div className="absolute inset-0 rounded-full bg-primary/10 motion-safe:animate-error-glow" />
        <div className="absolute inset-3 rounded-full border border-gold/40 bg-[hsl(var(--accent-gold)/0.10)]" />
        <div className="relative grid h-16 w-16 place-items-center rounded-2xl border border-primary/20 bg-card text-primary shadow-card">
          <Shield className="h-7 w-7 motion-safe:animate-error-icon-pulse" aria-hidden="true" />
          <LockKeyhole className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-primary p-1 text-primary-foreground" aria-hidden="true" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto h-28 w-44">
      <div className="absolute inset-x-0 bottom-2 h-20 rounded-[28px] border border-border/70 bg-card shadow-card" />
      <div className="absolute left-5 top-5 h-4 w-4 rounded-full bg-primary/20 motion-safe:animate-error-dot" />
      <div className="absolute right-8 top-3 h-3 w-3 rounded-full bg-[hsl(var(--accent-gold)/0.55)] motion-safe:animate-error-dot-delayed" />
      <div className="absolute left-1/2 top-8 -translate-x-1/2 text-primary motion-safe:animate-error-search">
        <Search className="h-12 w-12" aria-hidden="true" />
      </div>
      <Compass className="absolute bottom-5 right-7 h-5 w-5 text-gold" aria-hidden="true" />
    </div>
  );
};

export const ErrorPageLayout = ({
  kind,
  title,
  subtitle,
  supportingText,
  actions,
  documentTitle,
}: ErrorPageLayoutProps) => {
  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);

  return (
    <main className="relative isolate grid min-h-screen overflow-hidden bg-background px-5 py-10 text-foreground sm:px-6">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-[-12rem] h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl motion-safe:animate-error-blob" />
        <div className="absolute bottom-[-10rem] right-[-8rem] h-[24rem] w-[24rem] rounded-full bg-[hsl(var(--accent-gold)/0.13)] blur-3xl motion-safe:animate-error-blob-slow" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,hsl(var(--foreground)/0.10)_1px,transparent_1px)] bg-[length:28px_28px] opacity-[0.18] motion-safe:animate-error-dots dark:opacity-[0.10]" />
      </div>

      <section
        aria-labelledby={`${kind}-title`}
        className="mx-auto grid w-full max-w-2xl place-items-center self-center"
      >
        <div className="w-full rounded-[28px] border border-border/70 bg-card/90 px-6 py-9 text-center shadow-lift backdrop-blur-xl motion-safe:animate-fade-up sm:px-10 sm:py-11">
          <AnimatedErrorIllustration kind={kind} />

          {kind === "404" && (
            <p className="mt-6 text-[64px] font-bold leading-none tracking-normal text-primary motion-safe:animate-error-float sm:text-[86px]">
              404
            </p>
          )}

          <div className={kind === "404" ? "mt-4" : "mt-7"}>
            <div className="mx-auto mb-4 h-1 w-14 rounded-full bg-[hsl(var(--accent-gold))]" />
            <h1 id={`${kind}-title`} className="text-[30px] font-bold leading-tight tracking-tight sm:text-[40px]">
              {title}
            </h1>
            <p className="mx-auto mt-3 max-w-md text-[16px] leading-7 text-muted-foreground sm:text-[17px]">
              {subtitle}
            </p>
            <p className="mx-auto mt-3 max-w-md text-[14px] leading-6 text-muted-foreground">
              {supportingText}
            </p>
          </div>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            {actions.map((action) =>
              action.to ? (
                <Link key={action.label} to={action.to} className={actionClassName(action.variant)}>
                  {action.icon}
                  {action.label}
                </Link>
              ) : (
                <button key={action.label} type="button" onClick={action.onClick} className={actionClassName(action.variant)}>
                  {action.icon}
                  {action.label}
                </button>
              ),
            )}
          </div>
        </div>
      </section>
    </main>
  );
};

export const ForbiddenPage = () => {
  const navigate = useNavigate();

  return (
    <ErrorPageLayout
      kind="403"
      title="Access not allowed"
      subtitle="This area is private. You don't have permission to view this page."
      supportingText="If you believe this is a mistake, please go back or return home."
      documentTitle="Access not allowed | OfferZone"
      actions={[
        { label: "Go home", to: "/", icon: <Home className="h-4 w-4" aria-hidden="true" />, variant: "primary" },
        {
          label: "Go back",
          onClick: () => navigate(-1),
          icon: <ArrowLeft className="h-4 w-4" aria-hidden="true" />,
          variant: "secondary",
        },
      ]}
    />
  );
};

export const NotFoundPage = () => (
  <ErrorPageLayout
    kind="404"
    title="Page not found"
    subtitle="We couldn't find the page you're looking for."
    supportingText="The offer may have expired, the shop may be unavailable, or the link may be incorrect."
    documentTitle="404 | OfferZone"
    actions={[
      { label: "Explore offers", to: "/search", icon: <Search className="h-4 w-4" aria-hidden="true" />, variant: "primary" },
      { label: "Go home", to: "/", icon: <Home className="h-4 w-4" aria-hidden="true" />, variant: "secondary" },
    ]}
  />
);
