// No Gmail in the demo: approval falls back to "approved, send it yourself", exactly as in the app without credentials.
export const GMAIL_ENV = ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN", "GMAIL_SENDER"];
export const gmailConfigured = () => false;
export async function sendEmail(): Promise<never> {
  throw new Error("Gmail is not connected in the demo");
}
