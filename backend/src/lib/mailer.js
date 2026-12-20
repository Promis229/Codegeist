import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

/**
 * Envoi d'e-mail.
 *  - test            : kept in `outbox` (checked by the tests)
 *  - SMTP_URL defini : envoi reel (ex. smtps://user:pass@smtp.example.com:465), expediteur MAIL_FROM
 *  - otherwise, outside prod: the full message is written to the console (the 6-digit code is readable there)
 *  - otherwise, in prod: EXPLICIT FAILURE (503 email_unavailable). We never pretend a code was sent when nothing was:
 *                      the user sees the error instead of waiting for an e-mail that will never come.
 * SMTP failures (refused credentials, unreachable server) give the same error; the detail is logged server side,
 * never writing the content of the message (it contains codes and secret links).
 */
export const outbox = [];

let transport;
const smtp = () => (transport ??= nodemailer.createTransport(process.env.SMTP_URL));
export const mailConfigured = () => env.isTest || !!process.env.SMTP_URL || !env.isProd;

export async function sendMail({ to, subject, text }) {
  if (env.isTest) { outbox.push({ to, subject, text }); return; }
  if (process.env.SMTP_URL) {
    try {
      const info = await smtp().sendMail({ from: process.env.MAIL_FROM || 'Kairos <no-reply@localhost>', to, subject, text });
      if (!info.accepted?.length) throw new Error(`destinataire refuse : ${(info.rejected ?? []).join(',')}`);
    } catch (e) {
      console.error(`[mail] echec d'envoi a ${to} (${subject}) : ${e.message}`);
      throw new AppError(503, 'email_unavailable', "Sending the e-mail failed");
    }
    return;
  }
  if (!env.isProd) { console.log(`\n[mail:dev] a: ${to}\n[mail:dev] objet: ${subject}\n${text}\n`); return; }
  console.error(`[mail] SMTP_URL non configure : impossible d'envoyer "${subject}" a ${to}`);
  throw new AppError(503, 'email_unavailable', "E-mail sending is not configured on this server");
}
