import type { Quote } from "@/lib/delivery/quote";

const PHONE_DISPLAY = "(352) 528-1255";
const PHONE_HREF = "tel:+13525281255";

const TONE: Record<Quote["kind"], string> = {
  qualified: "border-green-700 bg-green-50 text-green-950",
  below_minimum: "border-amber-600 bg-amber-50 text-amber-950",
  custom_quote: "border-sky-700 bg-sky-50 text-sky-950",
  unknown_zip: "border-sky-700 bg-sky-50 text-sky-950",
};

// Renders a server-built message verbatim; only the phone number is made tappable.
export function MessageWithPhone({ message }: { message: string }) {
  const i = message.indexOf(PHONE_DISPLAY);
  if (i === -1) return <>{message}</>;
  return (
    <>
      {message.slice(0, i)}
      <a href={PHONE_HREF} className="font-semibold underline underline-offset-2">
        {PHONE_DISPLAY}
      </a>
      {message.slice(i + PHONE_DISPLAY.length)}
    </>
  );
}

export function CallButton({ className }: { className: string }) {
  return (
    <a
      href={PHONE_HREF}
      className={`mt-3 flex min-h-12 items-center justify-center rounded-lg px-4 text-base font-semibold text-white ${className}`}
    >
      Call {PHONE_DISPLAY}
    </a>
  );
}

export function QuoteResult({ quote, message }: { quote: Quote; message: string }) {
  const isCall = quote.kind === "custom_quote" || quote.kind === "unknown_zip";
  return (
    <div className={`rounded-lg border-l-4 p-4 text-base ${TONE[quote.kind]}`}>
      <p className="font-semibold">We&apos;ve received your request.</p>
      <p className="mt-1">
        <MessageWithPhone message={message} />
      </p>
      {isCall && <CallButton className="bg-sky-800" />}
    </div>
  );
}

export function SaveError({ message }: { message: string }) {
  return (
    <div className="rounded-lg border-l-4 border-red-700 bg-red-50 p-4 text-base text-red-950">
      <p>
        <MessageWithPhone message={message} />
      </p>
      <CallButton className="bg-red-800" />
    </div>
  );
}
