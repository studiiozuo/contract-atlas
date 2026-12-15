// Phase 2: stdio MCP server exposing search_businesses, fetch_website, find_email,
// upsert_company, upsert_contact, save_research, save_score, create_message_draft,
// get_lead, list_leads, get_settings, check_suppression.
import { prisma } from "@sp/db";

const leads = await prisma.company.count();
console.error(`mcp-prospect: scaffold only (Phase 2). DB reachable, ${leads} companies.`);
await prisma.$disconnect();
