import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { signIn, DashRole } from "@/lib/dashAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import { Shield, Store } from "lucide-react";
import { cn } from "@/lib/utils";

const DashLogin = () => {
  const nav = useNavigate();
  const loc = useLocation() as { state?: { role?: DashRole; from?: string } };
  const [role, setRole] = useState<DashRole>(loc.state?.role ?? "admin");
  const [email, setEmail] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    signIn(role, email || (role === "admin" ? "admin@offerzone.mt" : "owner@bakehouse.mt"));
    nav(role === "admin" ? "/admin" : "/shop", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-hero flex items-center justify-center p-6">
      <div className="w-full max-w-[440px] bg-card border border-border rounded-3xl shadow-lift p-8">
        <div className="flex items-center gap-2 mb-6">
          <OfferZoneLogo
            size={36}
            text="OfferZone Console"
            subtitle="Secure operator access"
            textClassName="text-[15px] font-semibold"
            subtitleClassName="text-[12px]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 bg-muted rounded-xl mb-6">
          {([
            { v: "admin", label: "Admin", icon: Shield },
            { v: "shop", label: "Shop owner", icon: Store },
          ] as const).map((opt) => (
            <button
              key={opt.v}
              type="button"
              onClick={() => setRole(opt.v)}
              className={cn(
                "flex items-center justify-center gap-2 py-2.5 rounded-lg text-[13px] font-medium transition-smooth",
                role === opt.v ? "bg-card shadow-soft text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <opt.icon className="w-4 h-4" />
              {opt.label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Email</label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={role === "admin" ? "admin@offerzone.mt" : "owner@yourshop.mt"}
              className="mt-1 h-11 rounded-xl"
            />
          </div>
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Password</label>
            <Input type="password" placeholder="••••••••" className="mt-1 h-11 rounded-xl" defaultValue="demo" />
          </div>
          <Button type="submit" className="w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold">
            Sign in to {role === "admin" ? "Admin" : "Shop"} Console
          </Button>
          <p className="text-[11px] text-center text-muted-foreground">
            Prototype access — credentials are not validated.
          </p>
        </form>
      </div>
    </div>
  );
};

export default DashLogin;
