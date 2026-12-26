/**
 * POST /api/demo — sends a Book a demo request to Veresk's inbox via
 * Azure Communication Services Email REST API (HMAC-SHA256 signed with
 * Node's built-in `node:crypto`, zero new npm dependencies).
 *
 * Configure on the `veresk` Azure Container App:
 *
 *   ACS_CONNECTION_STRING  (required secret) endpoint=https://...;accesskey=...
 *   DEMO_FROM_EMAIL        (required) verified ACS sender address
 *                                     (e.g. DoNotReply@<domain>.azurecomm.net)
 *   DEMO_TO_EMAIL          (optional) defaults to khademi@veresk.se
 *
 * Fails closed with 503 when not configured so the client can show the direct
 * mailto fallback instead of pretending an email was sent.
 */
import { createHash, createHmac } from 'node:crypto';
import { createFileRoute } from '@tanstack/react-router';

const DEFAULT_TO = 'khademi@veresk.se';
const ACS_API_VERSION = '2023-03-31';

interface DemoRequestBody {
  name?: unknown;
  email?: unknown;
  company?: unknown;
  message?: unknown;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function cleanText(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function parseAcsConnectionString(conn: string): { endpoint: string; accessKey: string } | null {
  let endpoint = '';
  let accessKey = '';
  for (const part of conn.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (key === 'endpoint') endpoint = val.replace(/\/+$/, '');
    if (key === 'accesskey') accessKey = val;
  }
  return endpoint && accessKey ? { endpoint, accessKey } : null;
}

function signAcsRequest(url: URL, body: string, accessKey: string) {
  const date = new Date().toUTCString();
  const contentHash = createHash('sha256').update(body, 'utf8').digest('base64');
  const stringToSign = `POST\n${url.pathname}${url.search}\n${date};${url.host};${contentHash}`;
  const signature = createHmac('sha256', Buffer.from(accessKey, 'base64'))
    .update(stringToSign, 'utf8')
    .digest('base64');

  return {
    'content-type': 'application/json',
    'x-ms-date': date,
    'x-ms-content-sha256': contentHash,
    Authorization: `HMAC-SHA256 SignedHeaders=x-ms-date;host;x-ms-content-sha256&Signature=${signature}`,
  };
}

export const Route = createFileRoute('/api/demo')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let payload: DemoRequestBody;
        try {
          payload = (await request.json()) as DemoRequestBody;
        } catch {
          return json({ error: 'Invalid JSON body.' }, 400);
        }

        const name = cleanText(payload.name, 120);
        const email = cleanText(payload.email, 200);
        const company = cleanText(payload.company, 160);
        const message = cleanText(payload.message, 4000);

        if (!name || !email || !company || !message) {
          return json({ error: 'All fields are required.' }, 400);
        }
        if (!isValidEmail(email)) {
          return json({ error: 'Please enter a valid work email address.' }, 400);
        }

        const connStr = process.env.ACS_CONNECTION_STRING?.trim();
        const senderAddress = process.env.DEMO_FROM_EMAIL?.trim();
        const acs = connStr ? parseAcsConnectionString(connStr) : null;

        if (!acs || !senderAddress) {
          return json(
            {
              error: 'Automatic email sending is not configured yet.',
              code: 'not_configured',
            },
            503,
          );
        }

        const to = process.env.DEMO_TO_EMAIL?.trim() || DEFAULT_TO;
        const subject = `Demo request — ${company}`;
        const plainText = [
          `Name: ${name}`,
          `Work email: ${email}`,
          `Company: ${company}`,
          '',
          'What would you like to explore:',
          message,
        ].join('\n');

        const url = new URL(`/emails:send?api-version=${ACS_API_VERSION}`, acs.endpoint);
        const body = JSON.stringify({
          senderAddress,
          content: { subject, plainText },
          recipients: { to: [{ address: to }] },
          replyTo: [{ address: email, displayName: name }],
        });

        try {
          const upstream = await fetch(url, {
            method: 'POST',
            headers: signAcsRequest(url, body, acs.accessKey),
            body,
          });

          if (!upstream.ok) {
            const detail = await upstream.text().catch(() => '');
            console.error('ACS Email API error:', upstream.status, detail);
            return json({ error: 'Could not send email right now.' }, 502);
          }

          return json({ ok: true });
        } catch (err) {
          console.error('Failed to send demo email:', err);
          return json({ error: 'Could not send email right now.' }, 502);
        }
      },
    },
  },
});
