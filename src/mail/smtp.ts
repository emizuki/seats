import { createTransport } from "nodemailer";
import { managementUrl } from "../events/links";
import type { Claim } from "./outbox";

type Details = {
  eventId: string;
  title: string;
  startsAt: Date;
  email: string;
  initialPosition: number | null;
};

const resend = process.env.MAIL_TRANSPORT === "resend";
const smtp = createTransport(resend ? {
  host: "smtp.resend.com", port: 465, secure: true,
  auth: { user: "resend", pass: process.env.RESEND_API_KEY },
} : { host: "mailpit", port: 1025, secure: false });

export async function send(job: Claim, details: Details): Promise<"accepted" | "rejected" | "retry"> {
  const { eventId, title, email, startsAt, initialPosition } = details;
  const url = await managementUrl(eventId, String(job.registrationId));
  const promoted = job.kind === "promotion";
  const status = promoted ? "A seat opened up. You are now confirmed!"
    : initialPosition === null ? "Your seat was confirmed at signup."
    : `You joined the waitlist at position ${initialPosition}.`;
  const key = `seats/${eventId}/${job.registrationId}/${job.kind}`;
  try {
    await smtp.sendMail({
      signal: AbortSignal.timeout(20_000),
      from: resend ? process.env.EMAIL_FROM : "Seats <hello@seats.example.test>",
      to: email,
      subject: promoted ? "Seats — You're off the waitlist" : "Seats — Registration received",
      text: [title, startsAt.toUTCString(), "", status, "", "Check your current status or cancel:", url,
        "", "Keep this link private. Anyone with it can cancel this registration."].join("\n"),
      headers: { "Resend-Idempotency-Key": key },
    });
    return "accepted";
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    const permanent = "command" in error && error.command === "RCPT TO" &&
      "responseCode" in error && Number(error.responseCode) >= 500 && Number(error.responseCode) < 600;
    console.warn("SMTP delivery", key, job.attempt, permanent ? "recipient rejected" : "will retry");
    return permanent ? "rejected" : "retry";
  }
}
