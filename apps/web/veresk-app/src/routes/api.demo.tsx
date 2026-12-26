/**
 * POST /api/demo — sends a Book a demo request to Veresk's inbox via Resend.
 *
 * Uses Resend's REST API with plain `fetch` so `veresk-app` stays free of new
 * dependencies. Configure on the container app:
 *
 *   RESEND_API_KEY   (required) API key from resend.com
 *   DEMO_TO_EMAIL    (optional) defaults to khademi@veresk.se
 *   DEMO_FROM_EMAIL  (optional) defaults to "Veresk Demo <onboarding@resend.dev>"
 *                               (switch to e.g. "Veresk <demo@veresk.se>" once
 *                               the veresk.se domain is verified in Resend)
 *
 * Fails closed with 503 when RESEND_API_KEY is unset so the client can show
 * the direct mailto fallback instead of pretending an email was sent.
 */
import { createFileRoute } from '@tanstack/react-router';

const DEFAULT_TO = 'khademi@veresk.se';
const DEFAULT_FROM = 'Veresk Demo <onboarding@resend.dev>';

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

        const apiKey = process.env.RESEND_API_KEY?.trim();
        if (!apiKey) {
          return json(
            {
              error: 'Automatic email sending is not configured yet.',
              code: 'not_configured',
            },
            503,
          );
        }

        const to = process.env.DEMO_TO_EMAIL?.trim() || DEFAULT_TO;
        const from = process.env.DEMO_FROM_EMAIL?.trim() || DEFAULT_FROM;
        const subject = `Demo request — ${company}`;
        const text = [
          `Name: ${name}`,
          `Work email: ${email}`,
          `Company: ${company}`,
          '',
          'What would you like to explore:',
          message,
        ].join('\n');

        try {
          const upstream = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              from,
              to: [to],
              reply_to: email,
              subject,
              text,
            }),
          });

          if (!upstream.ok) {
            const detail = await upstream.text().catch(() => '');
            console.error('Resend API error:', upstream.status, detail);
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
