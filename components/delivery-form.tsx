"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";

import { submitDeliveryRequest } from "@/app/actions";
import { BALE_TYPES } from "@/lib/delivery/zones";
import { QuoteResult, SaveError } from "@/components/quote-result";
import type { FormValues, SubmitState } from "@/lib/request/types";
import {
  deliveryRequestSchema,
  FIELD_NAMES,
  toFieldErrors,
  type FieldErrors,
  type FieldName,
} from "@/lib/validation";

const EMPTY: FormValues = { name: "", phone: "", zip: "", baleType: "", bales: "" };
const IDLE: SubmitState = { status: "idle" };

// Stable id per server response object, used to remount the fields after each response.
const responseIds = new WeakMap<object, number>();
let nextResponseId = 0;
function responseId(state: object): number {
  let id = responseIds.get(state);
  if (id === undefined) {
    id = nextResponseId++;
    responseIds.set(state, id);
  }
  return id;
}

const inputClass =
  "block w-full min-h-12 rounded-lg border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-900 aria-[invalid=true]:border-red-700 aria-[invalid=true]:border-2";

function readValues(form: HTMLFormElement): FormValues {
  const data = new FormData(form);
  const get = (k: string) => {
    const v = data.get(k);
    return typeof v === "string" ? v : "";
  };
  const values = {} as FormValues;
  for (const f of FIELD_NAMES) values[f] = get(f);
  return values;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-sm font-medium text-red-700">
      {message}
    </p>
  );
}

export function DeliveryForm() {
  const [state, formAction, pending] = useActionState(submitDeliveryRequest, IDLE);
  const [clientErrors, setClientErrors] = useState<FieldErrors | null>(null);
  const [lastValues, setLastValues] = useState<FormValues>(EMPTY);
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // Clear only after a qualified order; otherwise keep what the customer typed.
  let values: FormValues = EMPTY;
  if (state.status === "invalid" || state.status === "error") values = state.values;
  else if (state.status === "saved" && state.quote.kind !== "qualified") values = lastValues;

  const errors: FieldErrors =
    clientErrors ?? (state.status === "invalid" ? state.fieldErrors : {});

  function focusFirstInvalid(fieldErrors: FieldErrors) {
    const first = FIELD_NAMES.find((f) => fieldErrors[f]);
    if (!first) return;
    const target =
      first === "baleType"
        ? formRef.current?.querySelector<HTMLElement>('input[name="baleType"]')
        : formRef.current?.querySelector<HTMLElement>(`#${first}`);
    target?.focus();
  }

  // After each server response: announce/focus the result, or focus the first invalid field.
  useEffect(() => {
    if (state.status === "saved" || state.status === "error") {
      resultRef.current?.scrollIntoView({ block: "center" });
      resultRef.current?.focus();
    } else if (state.status === "invalid") {
      focusFirstInvalid(state.fieldErrors);
    }
  }, [state]);

  useEffect(() => {
    if (clientErrors) focusFirstInvalid(clientErrors);
  }, [clientErrors]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (pending) {
      event.preventDefault();
      return;
    }
    const submitted = readValues(event.currentTarget);
    const result = deliveryRequestSchema.safeParse(submitted);
    if (!result.success) {
      event.preventDefault();
      setClientErrors(toFieldErrors(result.error));
    } else {
      setClientErrors(null);
      setLastValues(submitted);
    }
  }

  const showResult = !pending && !clientErrors;

  const err = (f: FieldName) => errors[f];
  const a11y = (f: FieldName) => ({
    "aria-required": true as const,
    "aria-invalid": err(f) ? (true as const) : undefined,
    "aria-describedby": err(f) ? `${f}-error` : undefined,
  });

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      className="space-y-5"
    >
      {/* Remount only the fields on each response so defaultValue repopulates after React 19's form reset. */}
      <div key={responseId(state)} className="space-y-5">
      <div>
        <label htmlFor="name" className="mb-1 block text-base font-medium">
          Name
        </label>
        <input
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          defaultValue={values.name}
          className={inputClass}
          {...a11y("name")}
        />
        <FieldError id="name-error" message={err("name")} />
      </div>

      <div>
        <label htmlFor="phone" className="mb-1 block text-base font-medium">
          Phone
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          defaultValue={values.phone}
          className={inputClass}
          {...a11y("phone")}
        />
        <FieldError id="phone-error" message={err("phone")} />
      </div>

      <div>
        <label htmlFor="zip" className="mb-1 block text-base font-medium">
          Delivery ZIP code
        </label>
        <input
          id="zip"
          name="zip"
          type="text"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          defaultValue={values.zip}
          className={inputClass}
          {...a11y("zip")}
        />
        <FieldError id="zip-error" message={err("zip")} />
      </div>

      <fieldset
        role="radiogroup"
        aria-required="true"
        aria-invalid={err("baleType") ? true : undefined}
        aria-describedby={err("baleType") ? "baleType-error" : undefined}
      >
        <legend className="mb-1 text-base font-medium">Bale type</legend>
        <div className="grid grid-cols-2 gap-3">
          {BALE_TYPES.map((t) => (
            <label
              key={t}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-zinc-400 bg-white px-3 py-3 text-base has-checked:border-green-800 has-checked:bg-green-100 has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-green-800"
            >
              <input
                type="radio"
                name="baleType"
                value={t}
                defaultChecked={values.baleType === t}
                className="sr-only"
              />
              {t}
            </label>
          ))}
        </div>
        <FieldError id="baleType-error" message={err("baleType")} />
      </fieldset>

      <div>
        <label htmlFor="bales" className="mb-1 block text-base font-medium">
          Number of bales
        </label>
        <input
          id="bales"
          name="bales"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={values.bales}
          className={inputClass}
          {...a11y("bales")}
        />
        <FieldError id="bales-error" message={err("bales")} />
      </div>

      {/* Honeypot: invisible to people, left empty by real users. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Leave this field empty
          <input type="text" name="leave_blank" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      </div>

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-lg bg-green-800 px-4 py-3 text-base font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Sending…" : "Get my delivery quote"}
      </button>

      <div>
        {showResult && (state.status === "saved" || state.status === "error") && (
          <div ref={resultRef} tabIndex={-1} className="outline-none">
            {state.status === "saved" ? (
              <QuoteResult quote={state.quote} message={state.message} />
            ) : (
              <SaveError message={state.message} />
            )}
          </div>
        )}
      </div>
    </form>
  );
}
