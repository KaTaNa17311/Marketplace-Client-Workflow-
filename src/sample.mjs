const nda = `MUTUAL NON-DISCLOSURE AGREEMENT

This Mutual Non-Disclosure Agreement is entered into between Party A and Party B to evaluate a potential commercial relationship.

1. Confidential Information
Confidential Information means information disclosed by either party that is identified as confidential or that reasonably should be understood to be confidential given its nature and the circumstances of disclosure.

2. Permitted Use
Each party will use Confidential Information solely to evaluate the proposed relationship and will disclose it only to representatives with a need to know who are subject to appropriate confidentiality obligations.

3. Exclusions
Confidential Information excludes information that is publicly available, already lawfully known to the receiving party, independently developed, or lawfully received from a third party without restriction.

4. Term
The confidentiality obligations under this Agreement continue for one year from the date of disclosure.

5. Return or Destruction
Upon written request, the receiving party will return or destroy Confidential Information, subject to ordinary backup and legal retention requirements.`;

export const samples = [
  ['Mutual NDA', 'document', 'Please review the confidentiality period and add a clause for legally required disclosures.', nda, 'new', 0],
  ['Consultancy payment terms', 'query', 'How can we clarify when an invoice is due and what happens if an invoice is disputed?', '', 'new', 1],
  ['Software pilot agreement', 'document', 'Please clarify what happens to pilot data when the pilot ends.', 'SOFTWARE PILOT AGREEMENT\n\n1. Scope\nThe parties agree to a 30-day pilot of the software.\n\n2. Data\nThe provider will use pilot data solely to operate the pilot.\n\n3. Term\nThe pilot begins upon access being granted and ends after 30 days.', 'review', 2],
  ['Contractor onboarding', 'query', 'What information should we collect before preparing a contractor agreement?', '', 'sent', 4]
];

export async function seed(db, owner, firm) {
  const encoder = new TextEncoder();
  const ids = await Promise.all(samples.map(async (_, index) => {
    const hash = await crypto.subtle.digest('SHA-256', encoder.encode(owner + ':' + index));
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 32);
  }));
  for (const [index, [title, kind, question, source, status, days]] of samples.entries()) {
    const time = new Date(Date.now() - (days + 1) * 86400000).toISOString();
    const sent = status === 'sent';
    await db.prepare(`INSERT OR IGNORE INTO requests
      (id,owner_id,firm_id,service,title,kind,question,source,status,draft,response,created_at,changed_at,sent_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(ids[index], owner, firm, kind === 'query' ? 'consult' : 'review', title, kind, question, source, status, status === 'review' ? source : '',
        sent ? 'Collect the proposed scope, deliverables, fee and invoicing schedule, start and end dates, and the parties’ contact details. Confirm who will own the work product and what confidential information the contractor will access.' : '',
        time, time, sent ? time : null).run();
  }
}
