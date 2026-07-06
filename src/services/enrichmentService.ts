/**
 * Enrichment reveals a contact's PII (email + LinkedIn). It is gated by the
 * `mcp:enrich` scope at the tool layer, and every call is written to
 * `enrichment_logs` — an audit trail that also models per-client credit usage.
 */
import { contactRepo } from "../db/repositories/contactRepo.js";
import { NotFoundError } from "../errors.js";

export interface EnrichedContact {
  email: string | null;
  linkedin: string | null;
  phone: string | null;
}

export const enrichmentService = {
  enrich(contactId: string, clientId: string | undefined): EnrichedContact {
    const contact = contactRepo.getById(contactId);
    if (!contact) throw new NotFoundError("Contact", contactId);
    contactRepo.logEnrichment(contactId, clientId);
    return { email: contact.email, linkedin: contact.linkedin, phone: contact.phone };
  },
};
