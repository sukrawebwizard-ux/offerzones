import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn, signOut } from "@/lib/auth";
import { requireAdmin } from "@/lib/adminDashboard";

const AdminLogin = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const checkExistingSession = async () => {
      try {
        const admin = await requireAdmin();
        if (!active) return;

        if (admin.authorized) {
          navigate("/admin", { replace: true });
          return;
        }

        if (admin.signedIn) {
          await signOut();
        }
      } catch (checkError) {
        console.error("Unable to verify admin session:", checkError);
      } finally {
        if (active) setChecking(false);
      }
    };

    void checkExistingSession();

    return () => {
      active = false;
    };
  }, [navigate]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      const { error: signInError } = await signIn(email.trim(), password);
      if (signInError) {
        setError("Unable to sign in.");
        return;
      }

      const admin = await requireAdmin();
      if (!admin.authorized) {
        await signOut();
        setError("Unauthorized access");
        return;
      }

      navigate("/admin", { replace: true });
    } catch (loginError) {
      console.error("Unable to complete admin login:", loginError);
      setError("Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-muted-foreground">
        <div className="flex flex-col items-center gap-3">
          <OfferZoneLogo size={44} iconOnly />
          <span>Checking access...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-hero flex items-center justify-center p-6">
      <div className="w-full max-w-[440px] bg-card border border-border rounded-3xl shadow-lift p-8">
        <div className="flex items-center gap-2 mb-6">
          <OfferZoneLogo
            size={36}
            text="OfferZone Admin"
            subtitle="Secure operator access"
            textClassName="text-[15px] font-semibold"
            subtitleClassName="text-[12px]"
          />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Email</label>
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="admin@offerzone.mt"
              className="mt-1 h-11 rounded-xl"
              autoComplete="email"
              required
            />
          </div>
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Password</label>
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 h-11 rounded-xl"
              autoComplete="current-password"
              required
            />
          </div>
          {error && <p className="text-[12px] font-medium text-destructive">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold">
            {loading ? "Signing in..." : "Sign in to Admin Console"}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default AdminLogin;
