"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Pencil } from "lucide-react";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useAuthStore } from "@/stores/authStore";
import { identityApi, type IdentityUpdatePayload } from "@/lib/api/identity";
import { cn } from "@/lib/utils";

// PRIVACY: the values in this form (name, full Aadhaar, reason) must never be
// console.logged, put in a URL, or saved to localStorage. The form is cleared
// whenever the modal closes. The request is sent with a plain call (not
// useMutation) so the payload is not kept in the React Query mutation cache.

const EDITABLE_KYC_STATUSES = ["APPROVED", "REJECTED"];
const REASON_MIN = 10;
const REASON_MAX = 500;

// ─── Validation (mirrors the server; the server stays the authority) ──────
// Built with the RegExp constructor because the project targets ES2017,
// where TypeScript rejects a /u regex literal with \p{…}.
const NAME_RE = new RegExp("^[\\p{L}\\p{M} .'-]+$", "u");
const HAS_LETTER_RE = new RegExp("\\p{L}", "u");

// Verhoeff checksum tables — same algorithm the server uses.
const VD = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VP = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

function verhoeffValid(digits: string): boolean {
  let c = 0;
  const rev = digits.split("").reverse();
  for (let i = 0; i < rev.length; i++) c = VD[c][VP[i % 8][Number(rev[i])]];
  return c === 0;
}

const onlyDigits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");
const normaliseName = (v: string) => v.trim().normalize("NFC");
const groupAadhaar = (digits: string) => digits.replace(/(\d{4})(?=\d)/g, "$1 ");
const last4 = (digits: string) => (digits.length >= 4 ? digits.slice(-4) : "");

function validateName(raw: string): string | null {
  const name = normaliseName(raw);
  if (!name) return "Name is required.";
  const len = Array.from(name).length;
  if (len < 2 || len > 100) return "Name must be 2–100 characters.";
  if (!NAME_RE.test(name) || !HAS_LETTER_RE.test(name)) {
    return "Use letters, spaces and . ' - only.";
  }
  return null;
}

function validateAadhaar(digits: string): string | null {
  if (digits.length !== 12) return "Aadhaar must be 12 digits.";
  if (!/^[2-9]/.test(digits)) return "Aadhaar cannot start with 0 or 1.";
  if (!verhoeffValid(digits)) return "This is not a valid Aadhaar number. Check for typos.";
  return null;
}

function validateReason(raw: string): string | null {
  const len = raw.trim().length;
  if (len === 0) return "Reason is required.";
  if (len < REASON_MIN) return `Reason must be at least ${REASON_MIN} characters.`;
  if (len > REASON_MAX) return `Reason must be at most ${REASON_MAX} characters.`;
  return null;
}

// ─── Error codes → friendly text (never show raw server text) ─────────────
type Field = "name" | "aadhaar" | "reason";

const ERROR_MESSAGES: Record<string, { text: string; field?: Field }> = {
  FORBIDDEN: { text: "Only a Super Admin can edit identity details." },
  KYC_STATUS_NOT_EDITABLE: {
    text: "Identity can only be edited after KYC is approved or rejected. The KYC status may have just changed. Refresh the page.",
  },
  NO_FIELDS: { text: "Nothing has changed. Edit the name or the Aadhaar number first." },
  NOTHING_TO_CHANGE: { text: "Nothing has changed. These details already match." },
  INVALID_REASON: { text: `Reason must be ${REASON_MIN}–${REASON_MAX} characters.`, field: "reason" },
  INVALID_AADHAAR: { text: "This is not a valid Aadhaar number.", field: "aadhaar" },
  INVALID_NAME: { text: "Name must be 2–100 characters: letters, spaces and . ' - only.", field: "name" },
  AADHAAR_DUPLICATE: { text: "This Aadhaar number is already used by another account.", field: "aadhaar" },
  INVALID_BODY: { text: "The request could not be read. Please try again." },
  IDENTITY_UPDATE_FAILED: { text: "The update failed on the server and nothing was changed. Please try again." },
  NOT_FOUND: { text: "This user no longer exists." },
};

function describeError(err: unknown): { text: string; field?: Field } {
  const e = err as { response?: { status?: number; data?: { code?: unknown } } };
  if (!e?.response) {
    return { text: "Could not reach the server. Check your connection and try again." };
  }
  const code = typeof e.response.data?.code === "string" ? e.response.data.code : "";
  if (ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  if (e.response.status === 403) return ERROR_MESSAGES.FORBIDDEN;
  if (e.response.status === 404) return ERROR_MESSAGES.NOT_FOUND;
  return { text: "Could not update the identity details. Please try again." };
}

// ─── Section: button + modal, gated by role and KYC status ────────────────
interface EditIdentitySectionProps {
  userId: string;
  kycStatus: string;
  currentName: string;
  currentAadhaar: string | null;
  onUpdated: () => void;
}

/** "Edit identity" button for the KYC Status card. Renders nothing for SubAdmins. */
export function EditIdentitySection(props: EditIdentitySectionProps) {
  const isSuperAdmin = useAuthStore(
    (s) => s.admin?.role?.toUpperCase() === "SUPERADMIN"
  );
  const [open, setOpen] = useState(false);

  if (!isSuperAdmin) return null;

  const editable = EDITABLE_KYC_STATUSES.includes(props.kycStatus);

  return (
    <div className="pt-3 mt-1 border-t border-light-border dark:border-dark-border">
      <Button
        variant="outline"
        size="sm"
        icon={<Pencil size={13} />}
        onClick={() => setOpen(true)}
        disabled={!editable}
        aria-describedby={editable ? undefined : "edit-identity-hint"}
        className="w-full sm:w-auto"
      >
        Edit identity
      </Button>
      {!editable && (
        <p
          id="edit-identity-hint"
          className="mt-1.5 text-[12px] text-light-text-3 dark:text-dark-text-3"
        >
          Available after KYC is approved or rejected
        </p>
      )}
      {editable && (
        <EditIdentityModal
          isOpen={open}
          onClose={() => setOpen(false)}
          userId={props.userId}
          currentName={props.currentName}
          currentAadhaar={props.currentAadhaar}
          onUpdated={props.onUpdated}
        />
      )}
    </div>
  );
}

// ─── Modal (form step → confirm step) ─────────────────────────────────────
interface EditIdentityModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  currentName: string;
  currentAadhaar: string | null;
  onUpdated: () => void;
}

export function EditIdentityModal({
  isOpen,
  onClose,
  userId,
  currentName,
  currentAadhaar,
  onUpdated,
}: EditIdentityModalProps) {
  const currentDigits = onlyDigits(currentAadhaar);
  // The detail API may return the number masked; only prefill a full one.
  const currentIsFull = currentDigits.length === 12;
  const initialName = currentName.trim();

  const [step, setStep] = useState<"form" | "confirm">("form");
  const [name, setName] = useState("");
  const [aadhaar, setAadhaar] = useState(""); // digits only
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState<Record<Field, boolean>>({ name: false, aadhaar: false, reason: false });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [serverError, setServerError] = useState<{ text: string; field?: Field } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Prefill on open; wipe every value on close.
  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setAadhaar(currentIsFull ? currentDigits : "");
    } else {
      setName("");
      setAadhaar("");
      setReason("");
    }
    setStep("form");
    setTouched({ name: false, aadhaar: false, reason: false });
    setSubmitAttempted(false);
    setServerError(null);
    setSubmitting(false);
    // Only re-run when the modal opens or closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const nameChanged = normaliseName(name) !== normaliseName(initialName);
  const aadhaarChanged = aadhaar !== "" && aadhaar !== currentDigits;

  const nameError = validateName(name);
  const aadhaarError =
    aadhaar === "" ? (currentIsFull ? "Aadhaar number is required." : null) : aadhaarChanged ? validateAadhaar(aadhaar) : null;
  const reasonError = validateReason(reason);
  const nothingChanged = !nameChanged && !aadhaarChanged;

  const showErr = (f: Field) => touched[f] || submitAttempted;
  const fieldError = (f: Field, local: string | null) =>
    (showErr(f) ? local : null) ?? (serverError?.field === f ? serverError.text : null);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setServerError(null);
    if (nothingChanged) {
      setServerError({ text: "Nothing has changed. Edit the name or the Aadhaar number first." });
      return;
    }
    if ((nameChanged && nameError) || aadhaarError || reasonError) return;
    setStep("confirm");
  };

  const handleConfirm = async () => {
    const payload: IdentityUpdatePayload = { reason: reason.trim() };
    if (nameChanged) payload.fullName = normaliseName(name);
    if (aadhaarChanged) payload.aadhaarNumber = aadhaar;

    setSubmitting(true);
    try {
      await identityApi.update(userId, payload);
      toast.success("Identity details updated");
      setSubmitting(false);
      onClose();
      onUpdated();
    } catch (err) {
      // Do not log err: its config holds the request body.
      setServerError(describeError(err));
      setSubmitting(false);
      setStep("form");
    }
  };

  const reasonLen = reason.trim().length;
  const oldLast4 = last4(currentDigits);
  const inputCls = "input-base text-[16px] md:text-[14px] min-h-10";

  if (step === "confirm") {
    return (
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title="Confirm identity change"
        footer={
          <>
            <Button variant="outline" onClick={() => setStep("form")} disabled={submitting} className="min-h-10">
              Back
            </Button>
            <Button onClick={handleConfirm} loading={submitting} className="min-h-10">
              {submitting ? "Saving..." : "Confirm change"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-[13px] text-light-text-2 dark:text-dark-text-2">
            Check the change before saving.
          </p>
          <div className="space-y-3">
            {nameChanged && (
              <ChangeRow label="Name" from={initialName || "—"} to={normaliseName(name)} />
            )}
            {aadhaarChanged && (
              <ChangeRow
                label="Aadhaar"
                from={oldLast4 ? `•••• ${oldLast4}` : "—"}
                to={`•••• ${last4(aadhaar)}`}
                mono
              />
            )}
          </div>
          <div className="text-[13px]">
            <p className="text-light-text-2 dark:text-dark-text-2 mb-1">Reason</p>
            <p className="text-light-text dark:text-dark-text whitespace-pre-wrap break-words">
              {reason.trim()}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl px-3 py-2.5 bg-brand-orange-muted text-brand-orange text-[13px] font-medium">
            <AlertCircle size={15} className="shrink-0" />
            This change is logged.
          </div>
        </div>
      </Modal>
    );
  }

  const nameErr = fieldError("name", nameChanged ? nameError : null);
  const aadhaarErr = fieldError("aadhaar", aadhaarError);
  const reasonErr = fieldError("reason", reasonError);
  const bannerError = serverError && !serverError.field ? serverError.text : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Edit identity"
      footer={
        <>
          <Button variant="outline" onClick={handleClose} className="min-h-10">
            Cancel
          </Button>
          <Button type="submit" form="edit-identity-form" className="min-h-10">
            Review change
          </Button>
        </>
      }
    >
      <form id="edit-identity-form" onSubmit={handleReview} noValidate autoComplete="off" className="space-y-4">
        {bannerError && (
          <div role="alert" className="flex items-start gap-2 rounded-xl px-3 py-2.5 bg-brand-red-muted text-brand-red text-[13px]">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{bannerError}</span>
          </div>
        )}

        {/* Name */}
        <div>
          <label htmlFor="identity-name" className="block text-[13px] font-medium text-light-text dark:text-dark-text mb-1.5">
            Name
          </label>
          <input
            id="identity-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (serverError?.field === "name") setServerError(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, name: true }))}
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            aria-invalid={!!nameErr}
            aria-describedby={nameErr ? "identity-name-err" : undefined}
            className={cn(inputCls, nameErr && "!border-brand-red")}
          />
          {nameErr && <FieldError id="identity-name-err">{nameErr}</FieldError>}
        </div>

        {/* Aadhaar */}
        <div>
          <label htmlFor="identity-aadhaar" className="block text-[13px] font-medium text-light-text dark:text-dark-text mb-1.5">
            Aadhaar number
          </label>
          <input
            id="identity-aadhaar"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            data-lpignore="true"
            data-1p-ignore="true"
            placeholder="0000 0000 0000"
            value={groupAadhaar(aadhaar)}
            onChange={(e) => {
              setAadhaar(onlyDigits(e.target.value).slice(0, 12));
              if (serverError?.field === "aadhaar") setServerError(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, aadhaar: true }))}
            maxLength={14}
            aria-invalid={!!aadhaarErr}
            aria-describedby={aadhaarErr ? "identity-aadhaar-err" : "identity-aadhaar-hint"}
            className={cn(inputCls, "font-mono tracking-wider", aadhaarErr && "!border-brand-red")}
          />
          {aadhaarErr ? (
            <FieldError id="identity-aadhaar-err">{aadhaarErr}</FieldError>
          ) : (
            <p id="identity-aadhaar-hint" className="mt-1 text-[12px] text-light-text-3 dark:text-dark-text-3">
              {currentIsFull
                ? "12 digits. Leave as is to keep the current number."
                : oldLast4
                  ? `Current number ends in ${oldLast4}. Leave empty to keep it.`
                  : "No Aadhaar on file. Enter 12 digits to add one, or leave empty."}
            </p>
          )}
        </div>

        {/* Reason */}
        <div>
          <label htmlFor="identity-reason" className="block text-[13px] font-medium text-light-text dark:text-dark-text mb-1.5">
            Reason <span className="text-brand-red">*</span>
          </label>
          <textarea
            id="identity-reason"
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (serverError?.field === "reason") setServerError(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, reason: true }))}
            maxLength={REASON_MAX}
            autoComplete="off"
            placeholder="e.g. Name spelling corrected to match the Aadhaar card"
            aria-invalid={!!reasonErr}
            aria-describedby="identity-reason-count"
            className={cn(inputCls, "resize-none", reasonErr && "!border-brand-red")}
          />
          <div className="mt-1 flex items-start justify-between gap-3">
            {reasonErr ? <FieldError>{reasonErr}</FieldError> : <span />}
            <span
              id="identity-reason-count"
              className={cn(
                "text-[12px] tabular-nums shrink-0",
                reasonLen > 0 && reasonLen < REASON_MIN
                  ? "text-brand-orange"
                  : "text-light-text-3 dark:text-dark-text-3"
              )}
            >
              {reasonLen}/{REASON_MAX}
            </span>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function FieldError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1 text-[12px] text-brand-red">
      {children}
    </p>
  );
}

function ChangeRow({ label, from, to, mono }: { label: string; from: string; to: string; mono?: boolean }) {
  return (
    <div className="rounded-xl border border-light-border dark:border-dark-border px-3 py-2.5">
      <p className="text-[12px] text-light-text-2 dark:text-dark-text-2 mb-1">{label}</p>
      <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]", mono && "font-mono")}>
        <span className="text-light-text-3 dark:text-dark-text-3 line-through break-all">{from}</span>
        <ArrowRight size={14} className="shrink-0 text-light-text-3 dark:text-dark-text-3" />
        <span className="font-semibold text-light-text dark:text-dark-text break-all">{to}</span>
      </div>
    </div>
  );
}
