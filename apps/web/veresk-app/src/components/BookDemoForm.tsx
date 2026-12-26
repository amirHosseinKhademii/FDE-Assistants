/**
 * Book a demo — the firm's front-door form.
 *
 * Uses `@fde/uikit`'s own `Field`, `Mono`, `.ui-control`, `.ui-card`,
 * `.ui-btn` and `.ui-sweep` so control height, spacing, focus ring and accent
 * match the rest of the surface.
 *
 * Submits directly to `POST /api/demo`, which delivers the message to
 * `khademi@veresk.se` via Resend. If the server isn't configured yet (503) or
 * the request fails, a direct `mailto:` fallback is shown so no lead is lost.
 */
import { useState, type FormEvent } from 'react';
import { Field, Mono } from '@fde/uikit';
import type { DemoFormCopy } from '../lib/i18n';

export const DEMO_EMAIL = 'khademi@veresk.se';

function RequiredMark() {
  return (
    <span className="text-ui-accent" aria-hidden>
      *
    </span>
  );
}

function buildMailtoHref(
  copy: DemoFormCopy,
  {
    name,
    email,
    company,
    message,
  }: {
    name: string;
    email: string;
    company: string;
    message: string;
  },
) {
  const subject = `${copy.mailSubjectPrefix} — ${company.trim()}`;

  const lines = [
    `${copy.mailName}: ${name.trim()}`,
    `${copy.mailEmail}: ${email.trim()}`,
    `${copy.mailCompany}: ${company.trim()}`,
    '',
    copy.mailMessageHeading,
    message.trim(),
  ];

  return `mailto:${DEMO_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
}

export function BookDemoForm({ copy }: { copy: DemoFormCopy }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const canSubmit =
    !busy &&
    name.trim().length > 0 &&
    email.trim().length > 0 &&
    company.trim().length > 0 &&
    message.trim().length > 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    setBusy(true);
    setError(null);

    try {
      const response = await fetch('/api/demo', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          company: company.trim(),
          message: message.trim(),
        }),
      });

      if (response.ok) {
        setSent(true);
        return;
      }

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
      };
      setError(data.code === 'not_configured' ? copy.notConfigured : data.error || copy.errorFallback);
    } catch {
      setError(copy.errorFallback);
    } finally {
      setBusy(false);
    }
  }

  function handleReset() {
    setSent(false);
    setError(null);
    setName('');
    setEmail('');
    setCompany('');
    setMessage('');
  }

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText(DEMO_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard may be blocked; the mailto link and visible address remain */
    }
  }

  const mailtoHref = buildMailtoHref(copy, { name, email, company, message });

  return (
    <aside
      id="book-a-demo"
      className="ui-card lift-in p-5 sm:p-6"
      style={{ animationDelay: '180ms' }}
      aria-labelledby="book-demo-heading"
    >
      <h2
        id="book-demo-heading"
        className="font-mono text-sm font-semibold tracking-wide text-ui-fg uppercase"
      >
        {copy.heading}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-ui-dim">
        {copy.emailIntroPrefix}
        <a
          href={`mailto:${DEMO_EMAIL}`}
          className="text-ui-accent transition-opacity hover:opacity-80"
        >
          <Mono>{DEMO_EMAIL}</Mono>
        </a>
        {copy.emailIntroSuffix}
      </p>

      {sent ? (
        <div className="ui-rise mt-5 grid gap-3 border-t border-ui-line pt-5">
          <p className="text-sm leading-relaxed text-ui-fg">
            {copy.sentPrefix}
            <Mono className="text-ui-accent">{DEMO_EMAIL}</Mono>
            {copy.sentSuffix}
          </p>
          <p className="text-xs leading-relaxed text-ui-dim">{copy.sentFollowUp}</p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-1 w-fit cursor-pointer text-sm text-ui-accent transition-opacity hover:opacity-80"
          >
            {copy.sendAnother}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 grid gap-3.5">
          <Field label={copy.nameLabel} hint={<RequiredMark />}>
            <input
              type="text"
              name="name"
              required
              autoComplete="name"
              placeholder={copy.namePlaceholder}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="ui-control"
            />
          </Field>

          <Field label={copy.emailLabel} hint={<RequiredMark />}>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              placeholder={copy.emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ui-control"
            />
          </Field>

          <Field label={copy.companyLabel} hint={<RequiredMark />}>
            <input
              type="text"
              name="company"
              required
              autoComplete="organization"
              placeholder={copy.companyPlaceholder}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="ui-control"
            />
          </Field>

          <div className="grid gap-1.5">
            <Field label={copy.messageLabel} hint={<RequiredMark />}>
              <textarea
                name="message"
                required
                rows={4}
                placeholder={copy.messagePlaceholder}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="ui-control"
              />
            </Field>
            <p className="text-xs italic leading-relaxed text-ui-faint">{copy.messageHint}</p>
          </div>

          {error && (
            <div
              role="alert"
              className="ui-rise grid gap-2 rounded-lg border border-ui-danger/40 bg-ui-danger/5 p-3 text-xs leading-relaxed text-ui-fg/90"
            >
              <p>{error}</p>
              <div className="flex flex-wrap items-center gap-3">
                <a href={mailtoHref} className="text-ui-accent underline-offset-2 hover:underline">
                  {copy.openDraft}
                </a>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="cursor-pointer text-ui-dim transition-colors hover:text-ui-fg"
                >
                  {copied ? copy.copied : copy.copyEmail}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="ui-btn relative mt-1 w-full cursor-pointer overflow-hidden"
          >
            {busy && <span className="ui-sweep absolute inset-0" aria-hidden />}
            <span className="relative">{busy ? copy.submitting : copy.submit}</span>
          </button>
        </form>
      )}
    </aside>
  );
}
