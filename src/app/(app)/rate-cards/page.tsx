// MODULE 3 / FEATURE 1 - cost rate cards. Everyone who plans can read; only the commercial manager edits.
import { requirePermission, roleCan } from "@/lib/rbac";
import RateCardsBoard from "@/modules/module3/cost-rate-cards/components/RateCardsBoard";
import { listRateCards } from "@/modules/module3/cost-rate-cards/queries";

export default async function RateCardsPage() {
  const user = await requirePermission("ratecard.read");
  const { cards, currentId } = await listRateCards();
  return <RateCardsBoard cards={cards} currentId={currentId} canEdit={roleCan(user.role, "ratecard.write")} />;
}
