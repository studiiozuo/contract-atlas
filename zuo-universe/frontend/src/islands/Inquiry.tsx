import { useEffect, useState } from 'react';
import type { IslandProps } from './context';

/**
 * Progressive enhancement of the server-rendered inquiry form: same markup,
 * but submitted to the REST API with inline, accessible validation.
 * Without JavaScript the form posts to admin-post.php and still works.
 */
export function Inquiry({ ctx }: IslandProps) {
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    const form = ctx.el.querySelector<HTMLFormElement>('form.zuo-form');
    if (!form) return;
    const api = ctx.data.api.rest;

    // Refresh the signed time token in case the page came from a long-lived cache.
    void fetch(`${api}form-token`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const input = form.querySelector<HTMLInputElement>('input[name="zuo_t"]');
        if (j?.token && input) input.value = j.token;
      })
      .catch(() => {});

    // Pathway cards on the page select the radio without a reload.
    const pick = (e: Event) => {
      const a = (e.currentTarget as HTMLElement);
      const path = a.dataset.path;
      const radio = path ? form.querySelector<HTMLInputElement>(`input[name="pathway"][value="${CSS.escape(path)}"]`) : null;
      if (!radio) return;
      e.preventDefault();
      radio.checked = true;
      document.querySelectorAll('.zuo-paths a').forEach((x) => x.classList.toggle('is-active', x === a));
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(() => form.querySelector<HTMLInputElement>('input[name="name"]')?.focus({ preventScroll: true }), 500);
    };
    const pathLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.zuo-paths a[data-path]'));
    pathLinks.forEach((a) => a.addEventListener('click', pick));

    const clearErrors = () => {
      form.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'));
      form.querySelectorAll('.zuo-field__error').forEach((el) => el.remove());
    };
    const showError = (name: string, message: string) => {
      const field = form.querySelector<HTMLElement>(`[name="${name}"]`);
      if (!field) return null;
      field.setAttribute('aria-invalid', 'true');
      const id = `${field.id || name}-error`;
      const p = document.createElement('p');
      p.className = 'zuo-field__error';
      p.id = id;
      p.textContent = message;
      (field.closest('.zuo-field, fieldset') ?? field.parentElement)?.appendChild(p);
      field.setAttribute('aria-describedby', id);
      return field;
    };

    const onSubmit = async (e: SubmitEvent) => {
      e.preventDefault();
      clearErrors();
      setStatus(null);
      const fd = new FormData(form);
      const body: Record<string, string> = {};
      fd.forEach((v, k) => { body[k] = String(v); });
      // Client-side checks mirror the server's (the server remains authoritative).
      const errs: [string, string][] = [];
      if (!body.pathway) errs.push(['pathway', 'Choose what you would like to discuss.']);
      if ((body.name ?? '').trim().length < 2) errs.push(['name', 'Please enter your name.']);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email ?? '')) errs.push(['email', 'Please enter a valid email address.']);
      if ((body.message ?? '').trim().length < 20) errs.push(['message', 'Tell me a little more — at least 20 characters.']);
      if (!body.consent) errs.push(['consent', 'Please confirm you agree to the privacy note.']);
      if (errs.length) {
        const first = errs.map(([n, m]) => showError(n, m)).find(Boolean);
        first?.focus();
        setStatus({ ok: false, message: 'Please check the highlighted fields.' });
        return;
      }
      const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (button) { button.disabled = true; button.textContent = 'Sending…'; }
      try {
        const res = await fetch(`${api}inquiry`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
        const json = await res.json();
        if (json.ok) {
          form.reset();
          setStatus({ ok: true, message: json.message });
        } else {
          const first = Object.entries(json.errors ?? {}).filter(([k]) => k !== 'form').map(([k, m]) => showError(k, String(m))).find(Boolean);
          first?.focus();
          setStatus({ ok: false, message: json.message ?? 'Something went wrong.' });
        }
      } catch {
        setStatus({ ok: false, message: 'Network error — please try again, or the form will also work with JavaScript turned off.' });
      } finally {
        if (button) { button.disabled = false; button.textContent = 'Send inquiry'; }
      }
    };
    form.addEventListener('submit', onSubmit);
    return () => {
      form.removeEventListener('submit', onSubmit);
      pathLinks.forEach((a) => a.removeEventListener('click', pick));
    };
  }, [ctx]);

  if (!status) return null;
  return (
    <p className={`zuo-notice zuo-notice--${status.ok ? 'ok' : 'error'}`} role={status.ok ? 'status' : 'alert'} style={{ marginTop: 20 }}>
      {status.message}
    </p>
  );
}
