"use client";

import React, { useState } from "react";
import { uiStringsFor } from "@/lib/ui-strings";

export function ContactForm() {
  const s = uiStringsFor("en");
  const [status, setStatus] = useState<string>("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const email = String(fd.get("email") || "").trim();
    const message = String(fd.get("message") || "").trim();
    const name = String(fd.get("name") || "").trim();
    const subject = String(fd.get("subject") || "").trim();
    if (!email || !message) {
      setState("error");
      setStatus(s.contactRequired);
      return;
    }
    setState("sending");
    setStatus(s.contactSending);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, subject, message }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json && json.stored) {
        setState("sent");
        setStatus(s.contactSent);
        form.reset();
      } else {
        setState("error");
        setStatus(s.contactError);
      }
    } catch {
      setState("error");
      setStatus(s.contactError);
    }
  }

  return (
    <form className="fm-contact-form" data-shipsite-contact="" onSubmit={onSubmit} noValidate>
      <div className="fm-field">
        <label htmlFor="contact-name">{s.contactName}</label>
        <input id="contact-name" name="name" type="text" autoComplete="name" />
      </div>
      <div className="fm-field">
        <label htmlFor="contact-email">{s.contactEmail}</label>
        <input id="contact-email" name="email" type="email" autoComplete="email" required aria-required="true" />
      </div>
      <div className="fm-field">
        <label htmlFor="contact-subject">Topic</label>
        <select id="contact-subject" name="subject" defaultValue="result">
          <option value="result">A result that looks wrong</option>
          <option value="feature">A feature that is missing</option>
          <option value="billing">A plan or billing question</option>
          <option value="privacy">A privacy or deletion request</option>
          <option value="other">Something else</option>
        </select>
      </div>
      <div className="fm-field">
        <label htmlFor="contact-message">{s.contactMessage}</label>
        <textarea id="contact-message" name="message" rows={6} required aria-required="true" />
      </div>
      <button
        type="submit"
        className="fm-btn fm-btn-primary fm-contact-submit"
        aria-busy={state === "sending" ? "true" : undefined}
        disabled={state === "sending"}
      >
        {state === "sending" ? s.contactSending : s.contactSend}
      </button>
      <p
        className={`fm-form-status${state === "error" ? " is-error" : ""}${state === "sent" ? " is-sent" : ""}`}
        data-shipsite-status=""
        role="status"
        aria-live="polite"
      >
        {status}
      </p>
    </form>
  );
}
