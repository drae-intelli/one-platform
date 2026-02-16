/** Seed baseline reference data.
 *  This script is populated in Stage 1 with:
 *  - Default domains (Academy, Client Delivery, Internal Delivery, Ops/Resources)
 *  - Internal organization (Intellibus)
 *  - Initial GQ offerings (optional)
 */
async function seed() {
  console.log("Seeding database...");

  // Stage 1 will add seed data here.

  console.log("Seed complete.");
  process.exit(0);
}

seed().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
