const request = require("supertest");
const { app, adminClient } = require("./enterpriseHelpers");

describe("Amharic content for visitors", () => {
  test("news, projects, and awards use _am fields when lang=am and fall back to English", async () => {
    const admin = await adminClient();
    const news = await admin.post("/api/admin/news", {
      title: "Factory opening", title_am: "የፋብሪካ ምረቃ", summary: "We opened a factory.", summary_am: "",
      content: "Full story.", content_am: "ሙሉ ታሪክ።", status: "Published", category: "Technology", date: "Nov 1, 2026",
    });
    const am = await request(app).get(`/api/news/${news.body.id}?lang=am`);
    expect(am.body.title).toBe("የፋብሪካ ምረቃ");
    expect(am.body.content).toBe("ሙሉ ታሪክ።");
    expect(am.body.summary).toBe("We opened a factory."); // empty Amharic falls back
    expect((await request(app).get(`/api/news/${news.body.id}`)).body.title).toBe("Factory opening");

    const award = await admin.post("/api/admin/awards", {
      name: "Best Device", name_am: "ምርጥ መሣሪያ", org: "Tech Council", description: "Great.", description_am: "ድንቅ።", status: "Published", date: "Nov 2, 2026",
    });
    const awards = (await request(app).get("/api/awards?lang=am")).body;
    expect(awards.find((entry) => entry.id === award.body.id)).toMatchObject({ name: "ምርጥ መሣሪያ", org: "Tech Council", description: "ድንቅ።" });

    const project = await admin.post("/api/admin/projects", {
      title: "Bole Gate", title_am: "የቦሌ በር", summary: "Gate install.", status: "Published", visibility: "Public", updated: "Nov 3, 2026",
    });
    expect((await request(app).get(`/api/projects/${project.body.id}?lang=am`)).body.title).toBe("የቦሌ በር");
  });

  test("admin-added products and the assistant support Amharic", async () => {
    const admin = await adminClient();
    const product = await admin.post("/api/admin/products", {
      name: "Smart Meter", name_am: "ብልህ ቆጣሪ", snippet: "Measures power.", snippet_am: "ኃይል ይለካል።",
      description: "", features: [], benefits: [], status: "Published",
    });
    const amList = (await request(app).get("/api/products?lang=am")).body;
    const entry = amList.find((item) => item.slug === `smart-meter-${product.body.id}`);
    expect(entry).toMatchObject({ name: "ብልህ ቆጣሪ", summary: "ኃይል ይለካል።" });
    // Same address in both languages.
    expect((await request(app).get(`/api/products/smart-meter-${product.body.id}`)).body.name).toBe("Smart Meter");

    const welcome = await request(app).get("/api/assistant/welcome?lang=am");
    expect(welcome.body.message).toMatch(/እንኳን በደህና መጡ/);
    expect(welcome.body.suggestions[0].label).toMatch(/[ሀ-፿]/);
    expect((await request(app).get("/api/assistant/welcome")).body.message).toMatch(/^Welcome/);
  });
});
