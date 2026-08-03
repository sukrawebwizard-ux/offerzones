import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const homeContainerClass = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";

export const HomeContainer = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn(homeContainerClass, className)}>{children}</div>
);

export const HomeSection = ({ children, className }: { children: ReactNode; className?: string }) => (
  <section className={cn(homeContainerClass, className)}>{children}</section>
);
