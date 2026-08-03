import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound } from "lucide-react";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updatePassword } from "@/lib/auth";

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const navigate = useNavigate();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const { error } = await updatePassword(password);

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    setMessage("Password updated. Redirecting to your profile...");
    setLoading(false);
    window.setTimeout(() => navigate("/profile"), 900);
  };

  return (
    <main className="min-h-screen bg-gradient-hero flex items-center justify-center p-6">
      <section className="w-full max-w-[440px] bg-card border border-border rounded-3xl shadow-lift p-8">
        <Link to="/" className="inline-flex items-center gap-2 mb-7">
          <OfferZoneLogo size={36} textClassName="text-[17px]" />
        </Link>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-full bg-primary-soft text-primary grid place-items-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[22px] font-bold tracking-tight">Set your password</h1>
            <p className="text-[13px] text-muted-foreground">Create a password for your shop owner account.</p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">New password</label>
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 h-11 rounded-xl"
              required
            />
          </div>
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Confirm password</label>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1 h-11 rounded-xl"
              required
            />
          </div>

          {error && <p className="text-[13px] text-destructive">{error}</p>}
          {message && <p className="text-[13px] text-primary">{message}</p>}

          <Button type="submit" disabled={loading} className="w-full h-11 rounded-xl font-semibold">
            {loading ? "Updating..." : "Update password"}
          </Button>
        </form>
      </section>
    </main>
  );
};

export default ResetPassword;
