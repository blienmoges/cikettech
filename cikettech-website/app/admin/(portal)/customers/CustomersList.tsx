"use client";

import Link from "next/link";
import { ExportButton } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import { useState } from "react";
import { EyeIcon, PlusIcon, SearchIcon } from "../../../components/admin-icons";

export type Customer = {
  id: string;
  full_name: string;
  organization: string;
  email: string;
  phone: string;
  address: string;
  customer_type: string;
  created_at: string;
  updated_at: string;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString();
}

export default function CustomersList({ customers }: { customers: Customer[] }) {
  const canEdit = useSession().canWrite("customers");
  const [search, setSearch] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = customers.filter((customer) =>
    [customer.full_name, customer.organization, customer.email, customer.phone]
      .some((value) => value?.toLowerCase().includes(normalizedSearch))
  );

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Customers</h1>
          <p>Manage enterprise customer contact records.</p>
        </div>
        <div className="admin-form-actions ent-head-actions">
          <ExportButton dataset="customers" />
          {canEdit && (
          <Link className="primary-button admin-new-btn" href="/admin/customers/new">
            <PlusIcon /> Add Customer
          </Link>
          )}
        </div>
      </div>

      <section className="admin-card admin-products-card" aria-label="Customer list">
        <div className="admin-search-row">
          <label className="admin-search">
            <SearchIcon />
            <span className="sr-only">Search customers</span>
            <input
              type="search"
              placeholder="Search customers..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Customer</th>
                <th>Organization</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Type</th>
                <th>Created</th>
                <th>Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((customer) => (
                <tr key={customer.id}>
                  <td className="admin-table-name">{customer.id.slice(0, 8)}</td>
                  <td>{customer.full_name}</td>
                  <td>{customer.organization || "—"}</td>
                  <td>{customer.email || "—"}</td>
                  <td>{customer.phone || "—"}</td>
                  <td>{customer.customer_type}</td>
                  <td>{formatDate(customer.created_at)}</td>
                  <td>{formatDate(customer.updated_at)}</td>
                  <td>
                    <Link
                      className="admin-view-btn"
                      href={`/admin/customers/${customer.id}`}
                      aria-label={`View ${customer.full_name}`}
                    >
                      <EyeIcon />
                    </Link>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="admin-empty-row">
                    {customers.length ? "No customers match your search." : "No customers yet. Add a customer to get started."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-table-footer">
          <span>Showing {filtered.length} of {customers.length} customers</span>
        </div>
      </section>
    </>
  );
}
