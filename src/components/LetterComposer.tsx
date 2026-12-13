import { motion, useReducedMotion } from 'motion/react';
import { useCallback, useId, useRef, useState } from 'react';
import { LIMITS } from '../../supabase/functions/_shared/catalog';
import { sanitizeText, visibleLength } from '../../supabase/functions/_shared/validation';
import { audio } from '../audio/engine';
import { useDialog } from '../hooks/useDialog';
import { OrnamentSvg } from '../ornaments/OrnamentSvg';
import { botFields } from '../flow/botFields';
import { useExperience } from '../state/experienceStore';
import type { Signature } from '../types';
import { ArrowLeft, ArrowRight } from './icons';
import { turnstileEnabled } from '../config/env';
import { Turnstile } from './Turnstile';

const SIGNATURE_COPY: Record<Signature, { label: string; hint: (owner: string) => string }> = {
  signed: { label: 'Signed', hint: (o) => `Your name hangs with the ornament, and ${o} reads it on Christmas Day.` },
  secret: { label: 'Secret until Christmas', hint: (o) => `The tree just says “a secret friend”. ${o} learns it was you when the letter opens.` },
  anonymous: { label: 'Anonymous', hint: (o) => `No name anywhere, not even inside the letter. ${o} only gets your words.` },
};

export function LetterComposer({ ownerName }: { ownerName: string }) {
  const draft = useExperience((s) => s.draft);
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [error, setError] = useState<{ field: 'message' | 'name' | 'captcha'; text: string } | null>(null);
  const [website, setWebsite] = useState('');
  const ids = { msg: useId(), name: useId(), hint: useId(), err: useId() };

  const back = useCallback(() => {
    audio.play('close');
    useExperience.getState().setPhase('box');
  }, []);
  const close = useCallback(() => {
    audio.play('close');
    useExperience.getState().resetFlow(true);
  }, []);
  useDialog(ref, close);

  const length = visibleLength(sanitizeText(draft.message, true));
  const left = LIMITS.messageMax - length;

  const next = () => {
    const message = sanitizeText(draft.message, true);
    if (visibleLength(message) < LIMITS.messageMin) {
      setError({ field: 'message', text: 'Write a few words first — even one line is lovely.' });
      ref.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
      return;
    }
    if (visibleLength(message) > LIMITS.messageMax) {
      setError({ field: 'message', text: `That’s a little long — letters can be up to ${LIMITS.messageMax} characters.` });
      return;
    }
    const name = sanitizeText(draft.name, false);
    if (draft.signature !== 'anonymous' && visibleLength(name) === 0) {
      setError({ field: 'name', text: 'Add your name or a nickname, or choose Anonymous.' });
      ref.current?.querySelector<HTMLInputElement>('input[type="text"]')?.focus();
      return;
    }
    if (visibleLength(name) > LIMITS.nameMax) {
      setError({ field: 'name', text: `Names can be up to ${LIMITS.nameMax} characters.` });
      return;
    }
    if (turnstileEnabled && !botFields.turnstileToken) {
      setError({ field: 'captcha', text: 'One moment — we’re checking you’re a person, not a snowbot.' });
      return;
    }
    botFields.website = website;
    setError(null);
    audio.play('seal');
    useExperience.getState().updateDraft({ message, name });
    useExperience.getState().setPhase('place');
  };

  return (
    <>
      <motion.div className="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />
      <motion.div
        ref={ref}
        className="letter"
        role="dialog"
        aria-modal="true"
        aria-labelledby="letter-greeting"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 80, rotate: -1.5 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 60, transition: { duration: 0.35 } }}
        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="stationery">
          <div className="stationery__border" />
          <div className="stationery__ornament">
            <OrnamentSvg kind={draft.kind} color={draft.color} finish={draft.finish} size="100%" />
          </div>
          <p className="eyebrow stationery__eyebrow">A letter, sealed until Christmas</p>
          <h2 id="letter-greeting" className="stationery__greeting">
            Dear {ownerName},
          </h2>
          <label htmlFor={ids.msg} className="sr-only">
            Your message to {ownerName}
          </label>
          <textarea
            id={ids.msg}
            data-autofocus
            value={draft.message}
            maxLength={LIMITS.messageMax + 200}
            placeholder="A memory, a wish, a thank-you…"
            aria-invalid={error?.field === 'message'}
            aria-describedby={error?.field === 'message' ? ids.err : undefined}
            onChange={(e) => {
              useExperience.getState().updateDraft({ message: e.target.value });
              if (error?.field === 'message') setError(null);
            }}
          />
          <div className="stationery__count" data-warn={left < 80} aria-live="polite">
            {left >= 0 ? `${left} characters left` : `${-left} over the limit`}
          </div>
          {error?.field === 'message' && (
            <p id={ids.err} className="field-error" role="alert">
              {error.text}
            </p>
          )}

          <div className="signoff">
            <div className="signoff__line">
              <label htmlFor={ids.name}>With love,</label>
              <input
                id={ids.name}
                type="text"
                autoComplete="nickname"
                value={draft.signature === 'anonymous' ? '' : draft.name}
                disabled={draft.signature === 'anonymous'}
                maxLength={LIMITS.nameMax + 10}
                placeholder={draft.signature === 'anonymous' ? 'a friend' : 'your name or nickname'}
                aria-invalid={error?.field === 'name'}
                aria-describedby={ids.hint}
                onChange={(e) => {
                  useExperience.getState().updateDraft({ name: e.target.value });
                  if (error?.field === 'name') setError(null);
                }}
              />
            </div>
            <fieldset className="sig-options">
              <legend className="sr-only">How should you sign it?</legend>
              {(Object.keys(SIGNATURE_COPY) as Signature[]).map((sig) => (
                <label key={sig} className="sig-option">
                  <input
                    type="radio"
                    name="signature"
                    value={sig}
                    checked={draft.signature === sig}
                    onChange={() => {
                      useExperience.getState().updateDraft({ signature: sig });
                      audio.play('click');
                      if (error?.field === 'name') setError(null);
                    }}
                  />
                  {SIGNATURE_COPY[sig].label}
                </label>
              ))}
            </fieldset>
            <p id={ids.hint} className="signoff__hint">
              {SIGNATURE_COPY[draft.signature].hint(ownerName)}
            </p>
            {error?.field === 'name' && (
              <p className="field-error" role="alert">
                {error.text}
              </p>
            )}
          </div>

          {/* Bots fill every field they find; people never see this one. */}
          <div className="honeypot" aria-hidden="true">
            <label>
              Website
              <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          <Turnstile
            onToken={(token) => {
              botFields.turnstileToken = token;
              if (token && error?.field === 'captcha') setError(null);
            }}
          />
          {error?.field === 'captcha' && (
            <p className="field-error" role="alert">
              {error.text}
            </p>
          )}
        </div>
        <div className="letter__footer">
          <button type="button" className="btn btn--ghost" onClick={back}>
            <ArrowLeft width={16} height={16} /> Ornaments
          </button>
          <button type="button" className="btn btn--primary" onClick={next}>
            Choose a spot <ArrowRight width={16} height={16} />
          </button>
        </div>
      </motion.div>
    </>
  );
}
