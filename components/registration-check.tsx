import Link from "next/link";

export function RegistrationCheck({age, agree, onAge, onAgree}: {
  age: string; agree: boolean; onAge: (age: string) => void; onAgree: (value: boolean) => void;
}) {
  return <div className="registration-check">
    <fieldset>
      <legend>Which age group are you in?</legend>
      <label><input type="radio" name="age-group" checked={age === "adult"} onChange={() => onAge("adult")} />18 or older</label>
      <label><input type="radio" name="age-group" checked={age === "minor"} onChange={() => onAge("minor")} />Under 18</label>
    </fieldset>
    {age === "minor" && <p role="status">Please stop here. Ask your parent or legal guardian to <Link href="/privacy/requests">request a review</Link> using their own account. Do not enter your details. A request alone cannot grant access.</p>}
    {age === "adult" && <label><input type="checkbox" checked={agree} onChange={event => onAgree(event.target.checked)} /><span>I agree to the <Link href="/terms" target="_blank">Terms of service</Link>.</span></label>}
    <p>Read our <Link href="/privacy" target="_blank">Privacy policy</Link>. No promotional email sign-up is required.</p>
  </div>;
}
