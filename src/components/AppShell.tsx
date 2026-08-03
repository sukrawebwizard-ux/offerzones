import { ReactNode } from "react";
import { TopNav } from "./TopNav";
import { BottomNav } from "./BottomNav";

export const AppShell = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-screen flex-col overflow-x-hidden bg-background">
    <TopNav />
    <main className="min-w-0 flex-1 overflow-x-hidden pb-24 md:pb-12">{children}</main>
    <BottomNav />
  </div>
);
