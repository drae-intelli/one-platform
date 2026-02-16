import { db } from "./index";
import { gqOffering } from "./schema/gq";
import { domain, organization } from "./schema/structure";

async function seed() {
  console.log("Seeding database...");

  // 1. Seed default domains
  const domains = [
    { name: "Academy" },
    { name: "Client Delivery" },
    { name: "Internal Delivery" },
    { name: "Ops/Resources" },
  ];

  for (const d of domains) {
    await db
      .insert(domain)
      .values({
        name: d.name,
        status: "active",
      })
      .onConflictDoNothing();
  }
  console.log(`  Domains seeded: ${domains.map((d) => d.name).join(", ")}`);

  // 2. Seed internal organization
  await db
    .insert(organization)
    .values({
      name: "Intellibus",
      type: "internal",
      status: "active",
    })
    .onConflictDoNothing();
  console.log("  Organization seeded: Intellibus");

  // 3. Seed initial GQ offerings
  const offerings = [
    { name: "ReactJs", category: "frontend" },
    { name: "SQL", category: "data" },
    { name: "AWS", category: "cloud" },
    { name: "Python", category: "backend" },
    { name: "TypeScript", category: "frontend" },
    { name: "QA Fundamentals", category: "qa" },
  ];

  for (const o of offerings) {
    await db
      .insert(gqOffering)
      .values({
        name: o.name,
        category: o.category,
        isActive: true,
      })
      .onConflictDoNothing();
  }
  console.log(
    `  GQ offerings seeded: ${offerings.map((o) => o.name).join(", ")}`
  );

  console.log("Seed complete.");
  process.exit(0);
}

seed().catch((error: unknown) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
