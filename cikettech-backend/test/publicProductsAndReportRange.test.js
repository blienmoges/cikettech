const request = require("supertest");
const { app, adminClient, unique } = require("./enterpriseHelpers");

describe("admin-managed products on the public site", () => {
  test("published products appear in the catalog with their own page; drafts do not", async () => {
    const admin = await adminClient();
    const published = await admin.post("/api/admin/products", {
      name: "Smart Door Lock",
      snippet: "Keyless access for offices.",
      description: "A connected door lock with PIN and card access.",
      features: ["PIN pad", "RFID cards"],
      benefits: ["No lost keys"],
      status: "Published",
      image: "/uploads/lock.png",
    });
    expect(published.status).toBe(201);
    const draft = await admin.post("/api/admin/products", { name: "Secret Prototype", snippet: "", description: "", features: [], benefits: [], status: "Draft" });
    expect(draft.status).toBe(201);

    const list = (await request(app).get("/api/products")).body;
    const entry = list.find((product) => product.name === "Smart Door Lock");
    expect(entry).toMatchObject({ summary: "Keyless access for offices.", image: "/uploads/lock.png" });
    expect(entry.slug).toBe(`smart-door-lock-${published.body.id}`);
    expect(list.some((product) => product.name === "Secret Prototype")).toBe(false);
    // The four flagship products are still listed once each.
    expect(list.filter((product) => product.slug === "parking-gate")).toHaveLength(1);
    expect(list.some((product) => product.name === "AI Smart Parking")).toBe(false);

    const detail = await request(app).get(`/api/products/${entry.slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.features).toEqual([
      { title: "PIN pad", description: "" },
      { title: "RFID cards", description: "" },
    ]);

    // Unpublishing removes it from the site.
    await admin.put(`/api/admin/products/${published.body.id}`, { status: "Draft" });
    expect((await request(app).get(`/api/products/${entry.slug}`)).status).toBe(404);
  });
});

describe("report date range", () => {
  test("in-period counts follow from/to", async () => {
    const admin = await adminClient();
    await admin.post("/api/admin/employees", { employee_number: unique("H"), full_name: "Range hire", status: "Active", hire_date: "2031-05-10" });
    await admin.post("/api/admin/business-projects", { project_name: unique("Range project"), status: "Planned", start_date: "2031-05-12" });

    const may = (await admin.get("/api/admin/reports?from=2031-05-01&to=2031-05-31")).body;
    expect(may.employees.hired_in_period).toBe(1);
    expect(may.business_projects.started_in_period).toBe(1);

    const june = (await admin.get("/api/admin/reports?from=2031-06-01&to=2031-06-30")).body;
    expect(june.employees.hired_in_period).toBe(0);
    expect(june.business_projects.started_in_period).toBe(0);
    expect(typeof june.customers.new_in_period).toBe("number");

    expect((await admin.get("/api/admin/reports?from=2031-06-30&to=2031-06-01")).status).toBe(400);
  });
});
