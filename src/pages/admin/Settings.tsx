import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { Surface, SectionTitle } from "@/components/dashboard/StatCard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

const AdminSettings = () => (
  <AdminLayout title="Settings">
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Surface>
        <SectionTitle title="Platform" />
        <form className="space-y-3" onSubmit={(e) => e.preventDefault()}>
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Platform name</label>
            <Input defaultValue="OfferZone Malta" className="mt-1 h-10 rounded-xl" />
          </div>
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Support email</label>
            <Input defaultValue="support@offerzone.mt" className="mt-1 h-10 rounded-xl" />
          </div>
          <Button className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground">Save</Button>
        </form>
      </Surface>
      <Surface>
        <SectionTitle title="Preferences" />
        <ul className="space-y-4">
          {[
            ["Auto-approve verified shops", true],
            ["Email digest for new reports", true],
            ["Allow guest browsing of offers", false],
          ].map(([l, v]) => (
            <li key={l as string} className="flex items-center justify-between">
              <span className="text-[14px]">{l}</span>
              <Switch defaultChecked={v as boolean} />
            </li>
          ))}
        </ul>
      </Surface>
    </div>
  </AdminLayout>
);

export default AdminSettings;
