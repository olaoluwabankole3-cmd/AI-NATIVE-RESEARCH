export type RegistrationCheck = {
  email: string;
  provider: "email" | "google";
  birthDate: string;
  accepted: true;
};

// Use calendar birthdays in UTC. A Feb 29 birthday reaches 18 on March 1
// in a non-leap year. Never persist the supplied date.
export function checkRegistration(input: unknown, now = new Date()) {
  if (!input || typeof input !== "object") return "Please complete the registration form.";
  const { provider, birthDate, accepted, email } = input as Partial<RegistrationCheck>;
  if (provider !== "email" && provider !== "google") return "Choose email or Google.";
  if (typeof email !== "string" || email.trim().length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
    return "Enter the email address you will use to register.";
  }
  if (accepted !== true) return "Confirm that you are 18 or older and accept the terms.";
  const invalid = "Enter a valid date of birth.";
  if (typeof birthDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return invalid;
  const born = new Date(birthDate + "T00:00:00Z");
  const today = now.toISOString().slice(0, 10);
  if (!Number.isFinite(born.getTime()) || born.toISOString().slice(0, 10) !== birthDate ||
      birthDate > today || born.getUTCFullYear() < 1900) return invalid;
  const cutoff = String(now.getUTCFullYear() - 18) + today.slice(4);
  return birthDate > cutoff ? "You must be at least 18 to register for Converge." : null;
}
