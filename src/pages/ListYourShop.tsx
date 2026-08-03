import { FormEvent, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Send, Store } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { submitShopApplication } from "@/lib/shopApplications";
import { cn } from "@/lib/utils";

const formDefaults = {
  business_name: "",
  owner_name: "",
  email: "",
  phone: "",
  vat_number: "",
  address: "",
  business_category: "",
  description: "",
};

type FormValues = typeof formDefaults;
type FormErrors = Partial<Record<keyof FormValues, string>>;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[+()\d\s.-]{6,}$/;

const fieldLabels: Record<keyof FormValues, string> = {
  business_name: "Business name",
  owner_name: "Owner name",
  email: "Email",
  phone: "Phone",
  vat_number: "VAT number",
  address: "Address",
  business_category: "Business category",
  description: "Description",
};

const validateForm = (values: FormValues) => {
  const errors: FormErrors = {};

  if (!values.business_name.trim()) errors.business_name = "Business name is required.";
  if (!values.owner_name.trim()) errors.owner_name = "Owner name is required.";
  if (!values.email.trim()) errors.email = "Email is required.";
  if (values.email.trim() && !emailPattern.test(values.email.trim())) errors.email = "Enter a valid email address.";
  if (!values.address.trim()) errors.address = "Address is required.";
  if (values.phone.trim() && !phonePattern.test(values.phone.trim())) errors.phone = "Enter a valid phone number.";
  if (values.vat_number.trim().length > 100) errors.vat_number = "VAT number must be 100 characters or fewer.";
  if (values.description.trim().length > 1000) errors.description = "Description must be 1000 characters or fewer.";

  return errors;
};

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="mt-1.5 text-[12px] font-medium text-destructive">{message}</p> : null;

const ListYourShop = () => {
  const { user } = useAuth();
  const [values, setValues] = useState<FormValues>(formDefaults);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const descriptionCount = values.description.length;
  const hasErrors = useMemo(() => Object.keys(errors).length > 0, [errors]);

  const setField = (field: keyof FormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setSubmitError("");
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(false);
    setSubmitError("");

    const nextErrors = validateForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSubmitting(true);
    const { error } = await submitShopApplication({
      ...values,
      submitted_by: user?.id ?? null,
    });
    setSubmitting(false);

    if (error) {
      console.error("Shop application submission failed:", error);
      setSubmitError("We could not submit your application. Please try again.");
      return;
    }

    setValues(formDefaults);
    setErrors({});
    setSubmitted(true);
  };

  return (
    <AppShell>
      <section className="bg-[linear-gradient(180deg,hsl(var(--primary-soft))_0%,hsl(var(--background))_48%,hsl(var(--background))_100%)]">
        <div className="container max-w-4xl px-4 py-10 md:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[hsl(var(--accent-gold)/0.36)] bg-card/80 px-3 py-1.5 text-[12px] font-semibold text-primary shadow-soft">
              <Store className="h-3.5 w-3.5" />
              Partner with OfferZone
            </span>
            <h1 className="mt-5 text-[32px] font-bold leading-tight tracking-tight md:text-[46px]">
              List your shop on OfferZone
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground md:text-[17px]">
              Submit your business details and our team will review your application.
            </p>
          </div>

          <div className="mx-auto mt-8 max-w-2xl rounded-[22px] border border-border/70 bg-card p-4 shadow-card md:p-7">
            {submitted ? (
              <div className="rounded-2xl border border-primary/20 bg-primary-soft p-5 text-center md:p-8">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary text-primary-foreground">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-[21px] font-bold tracking-tight">Application submitted</h2>
                <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-muted-foreground">
                  Thank you. Our team will review your details and contact you soon.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <p className="rounded-2xl border border-[hsl(var(--accent-gold)/0.28)] bg-[hsl(var(--accent-gold)/0.09)] px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
                  After approval, we'll create your shop account and you can complete your profile from the shop console.
                </p>

                <div className="grid gap-4 md:grid-cols-2">
                  {(["business_name", "owner_name", "email", "phone", "vat_number", "business_category"] as const).map((field) => (
                    <div key={field}>
                      <label htmlFor={field} className="text-[12px] font-semibold text-muted-foreground">
                        {fieldLabels[field]}
                        {["business_name", "owner_name", "email"].includes(field) && <span className="text-destructive"> *</span>}
                      </label>
                      <Input
                        id={field}
                        type={field === "email" ? "email" : field === "phone" ? "tel" : "text"}
                        value={values[field]}
                        onChange={(event) => setField(field, event.target.value)}
                        className={cn("mt-1.5 h-11 rounded-xl", errors[field] && "border-destructive focus-visible:ring-destructive")}
                        aria-invalid={Boolean(errors[field])}
                        required={["business_name", "owner_name", "email"].includes(field)}
                      />
                      <FieldError message={errors[field]} />
                    </div>
                  ))}
                </div>

                <div>
                  <label htmlFor="address" className="text-[12px] font-semibold text-muted-foreground">
                    Address <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="address"
                    value={values.address}
                    onChange={(event) => setField("address", event.target.value)}
                    className={cn("mt-1.5 h-11 rounded-xl", errors.address && "border-destructive focus-visible:ring-destructive")}
                    aria-invalid={Boolean(errors.address)}
                    required
                  />
                  <FieldError message={errors.address} />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="description" className="text-[12px] font-semibold text-muted-foreground">
                      Description
                    </label>
                    <span className={cn("text-[11px] text-muted-foreground", descriptionCount > 1000 && "text-destructive")}>
                      {descriptionCount}/1000
                    </span>
                  </div>
                  <Textarea
                    id="description"
                    value={values.description}
                    onChange={(event) => setField("description", event.target.value)}
                    className={cn("mt-1.5 min-h-[130px] rounded-xl", errors.description && "border-destructive focus-visible:ring-destructive")}
                    aria-invalid={Boolean(errors.description)}
                  />
                  <FieldError message={errors.description} />
                </div>

                {submitError && <div className="rounded-xl bg-destructive/10 px-4 py-3 text-[13px] text-destructive">{submitError}</div>}
                {hasErrors && !submitError && <div className="sr-only">Please correct the highlighted fields.</div>}

                <Button type="submit" disabled={submitting} className="h-12 w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {submitting ? "Submitting..." : "Submit application"}
                </Button>
              </form>
            )}
          </div>
        </div>
      </section>
    </AppShell>
  );
};

export default ListYourShop;
