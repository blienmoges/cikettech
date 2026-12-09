import { adminGet } from "../../../lib/admin-server";
import type { EnterpriseSettings } from "../_enterprise/types";
import SettingsForm from "./SettingsForm";

export const metadata = {
  title: "Enterprise Settings | CIKETTECH Admin",
  description: "Company details, approval rules, invoicing, and payroll rates.",
};

export default async function EnterpriseSettingsPage() {
  const settings = await adminGet<EnterpriseSettings>("/api/admin/enterprise/settings");
  return <SettingsForm settings={settings} />;
}
