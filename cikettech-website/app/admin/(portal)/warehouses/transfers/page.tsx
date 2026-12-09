import { adminGet } from "../../../../lib/admin-server";
import type { InventoryOption, StockTransfer, Warehouse } from "../../_enterprise/types";
import Transfers from "./Transfers";

export const metadata = {
  title: "Stock Transfers | CIKETTECH Admin",
  description: "Move stock between warehouses.",
};

export default async function TransfersPage({ searchParams }: { searchParams: Promise<{ from?: string; item?: string }> }) {
  const { from, item } = await searchParams;
  const [warehouses, items, transfers] = await Promise.all([
    adminGet<Warehouse[]>("/api/admin/warehouses"),
    adminGet<InventoryOption[]>("/api/admin/inventory"),
    adminGet<StockTransfer[]>("/api/admin/warehouses/transfers"),
  ]);
  return (
    <Transfers
      warehouses={warehouses.filter((warehouse) => warehouse.is_active)}
      items={items}
      transfers={transfers}
      initialFrom={from}
      initialItem={item}
    />
  );
}
