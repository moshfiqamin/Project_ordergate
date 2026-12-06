// MODULE 2 / FEATURE 1 - production lines and efficiency profiles.
import { requireUser, roleCan } from "@/lib/rbac";
import LinesBoard from "@/modules/module2/production-lines/components/LinesBoard";
import { categoryOptions, listLines } from "@/modules/module2/production-lines/queries";

export default async function LinesPage() {
  const user = await requireUser();
  const [lines, cats] = await Promise.all([listLines(), categoryOptions()]);
  return <LinesBoard lines={lines} categoryOptions={cats} canEdit={roleCan(user.role, "line.write")} />;
}
