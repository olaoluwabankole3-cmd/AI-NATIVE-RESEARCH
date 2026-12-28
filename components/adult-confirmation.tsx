import Link from "next/link";
import type { Ref } from "react";

export function AdultConfirmation({ inputRef }: { inputRef: Ref<HTMLInputElement> }) {
  return (
    <div className="mt-5 flex items-start gap-3 text-[13px] leading-6 text-white/90">
      <input id="adult-confirmation" type="checkbox" ref={inputRef} aria-labelledby="age-label terms-link" required
        className="mt-1 size-4 shrink-0 cursor-pointer accent-[#a4edc1]" />
      <div>
        <label id="age-label" htmlFor="adult-confirmation" className="cursor-pointer">
          I’m 18 or older and agree to the{" "}
        </label>
        <Link id="terms-link" href="/terms" target="_blank" rel="noopener" className="underline">Terms and Conditions</Link>.
        {" "}See our <Link href="/privacy" target="_blank" rel="noopener" className="underline">Privacy Policy</Link>.
      </div>
    </div>
  );
}
