"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Upload, Loader2, X, AlertTriangle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { adsApi, AD_PLACEMENTS, AD_PLACEMENT_LABELS } from "@/lib/api/ads";
import type { Ad, CreateAdPayload } from "@/lib/api/ads";
import { isoToIstDate, istDayEnd, istDayStart } from "@/lib/adSchedule";

const WA_LABEL_PICKS = ["Chat on WhatsApp", "Contact us", "Book a demo"];

// Soft image checks — warn only, never block the upload.
const MAX_IMAGE_KB = 300;
const RATIO_MIN = 2.7; // the app cover-crops to ~3.3:1 (Home/Nearby) and 5:1 (Wallet)
const RATIO_MAX = 3.4;

// Same rule as the server: 10-digit Indian mobile (6–9 start), optional 91/+91 prefix.
function isValidWhatsapp(value: string): boolean {
  const d = value.replace(/\D/g, "");
  const local = d.length === 10 ? d : d.length === 12 && d.startsWith("91") ? d.slice(2) : "";
  return /^[6-9]\d{9}$/.test(local);
}

const adSchema = z
  .object({
    name: z.string().min(2, "Internal name is required"),
    title: z.string().optional(),
    description: z.string().optional(),
    redirectUrl: z
      .string()
      .trim()
      .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Must start with http:// or https://"),
    placement: z.enum(["ALL", "FEED", "NEARBY", "WALLET"]),
    whatsappEnabled: z.boolean(),
    whatsappNumber: z.string().trim(),
    whatsappLabel: z.string().trim().max(20, "Max 20 characters"),
    whatsappMessage: z.string().trim().max(300, "Max 300 characters"),
    startDate: z.string(), // "YYYY-MM-DD" (IST) or ""
    endDate: z.string(),
  })
  .superRefine((d, ctx) => {
    if (d.startDate && d.endDate && d.endDate < d.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after the start date",
      });
    }
    if (d.whatsappEnabled && !isValidWhatsapp(d.whatsappNumber)) {
      ctx.addIssue({
        code: "custom",
        path: ["whatsappNumber"],
        message: "Enter a valid 10-digit Indian mobile number",
      });
    }
    if (!d.redirectUrl && !d.whatsappEnabled) {
      ctx.addIssue({
        code: "custom",
        path: ["redirectUrl"],
        message: "Add a Redirect URL or turn on the WhatsApp button",
      });
    }
  });

type AdFormData = z.infer<typeof adSchema>;

interface AdModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: CreateAdPayload) => Promise<void>;
  editAd?: Ad | null;
  loading?: boolean;
}

export function AdModal({ isOpen, onClose, onSubmit, editAd, loading }: AdModalProps) {
  const isEdit = !!editAd;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [imageUrl, setImageUrl] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [sizeWarning, setSizeWarning] = useState<string | null>(null);
  const [ratioWarning, setRatioWarning] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<AdFormData>({
    resolver: zodResolver(adSchema),
  });
  const whatsappEnabled = watch("whatsappEnabled");
  const startDate = watch("startDate");
  const endDate = watch("endDate");

  useEffect(() => {
    if (editAd) {
      reset({
        name: editAd.name,
        title: editAd.title ?? "",
        description: editAd.description ?? "",
        redirectUrl: editAd.redirectUrl ?? "",
        placement: editAd.placement ?? "ALL",
        whatsappEnabled: !!editAd.whatsappNumber,
        // Stored as 91XXXXXXXXXX — show the 10-digit part
        whatsappNumber: editAd.whatsappNumber ? editAd.whatsappNumber.replace(/^91/, "") : "",
        whatsappLabel: editAd.whatsappLabel ?? "",
        whatsappMessage: editAd.whatsappMessage ?? "",
        startDate: isoToIstDate(editAd.startsAt),
        endDate: isoToIstDate(editAd.endsAt),
      });
      setImageUrl(editAd.imageUrl);
    } else {
      reset({
        name: "",
        title: "",
        description: "",
        redirectUrl: "",
        placement: "ALL",
        whatsappEnabled: false,
        whatsappNumber: "",
        whatsappLabel: "",
        whatsappMessage: "",
        startDate: "",
        endDate: "",
      });
      setImageUrl("");
    }
    setUploadError(null);
    setImageError(null);
    setSizeWarning(null);
    setRatioWarning(null);
  }, [isOpen, editAd, reset]);

  const handleClose = () => {
    reset();
    setImageUrl("");
    setUploadError(null);
    setImageError(null);
    setSizeWarning(null);
    setRatioWarning(null);
    onClose();
  };

  const removeImage = () => {
    setImageUrl("");
    setSizeWarning(null);
    setRatioWarning(null);
  };

  // Runs for new uploads and for the saved image when editing.
  const handlePreviewLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
    if (!w || !h) return;
    const ratio = w / h;
    setRatioWarning(
      ratio < RATIO_MIN || ratio > RATIO_MAX
        ? `This image is ${w}×${h} (${ratio.toFixed(2)}:1). The app crops banners to about 3:1 (5:1 on Wallet), so parts of it will be cut off. 1200×400 works best.`
        : null
    );
  };

  const handleImageUpload = async (file: File) => {
    setIsUploading(true);
    setUploadError(null);
    setImageError(null);
    setRatioWarning(null);
    const kb = Math.round(file.size / 1024);
    setSizeWarning(
      kb > MAX_IMAGE_KB
        ? `This file is ${kb} KB. Images over ${MAX_IMAGE_KB} KB load slowly on mobile data — consider compressing it.`
        : null
    );
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
      const { uploadUrl, publicUrl } = await adsApi.getPresignedUploadUrl(ext);
      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      if (!putRes.ok) throw new Error("Upload failed");
      setImageUrl(publicUrl);
    } catch {
      setUploadError("Upload failed. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleImageUpload(file);
    // reset input so same file can be re-selected after removal
    e.target.value = "";
  };

  const handleFormSubmit = async (data: AdFormData) => {
    if (!imageUrl) {
      setImageError("Please upload an image");
      return;
    }
    const payload: CreateAdPayload = {
      name: data.name,
      title: data.title || undefined,
      description: data.description || undefined,
      imageUrl,
      redirectUrl: data.redirectUrl || null,
      placement: data.placement,
      // WhatsApp off → send nulls so the server clears all three fields
      whatsappNumber: data.whatsappEnabled ? data.whatsappNumber : null,
      whatsappLabel: data.whatsappEnabled ? data.whatsappLabel || null : null,
      whatsappMessage: data.whatsappEnabled ? data.whatsappMessage || null : null,
      // Whole IST days, inclusive; built as strings (never toISOString).
      // Empty → explicit null so the server clears the date.
      startsAt: istDayStart(data.startDate),
      endsAt: istDayEnd(data.endDate),
    };
    await onSubmit(payload);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={isEdit ? `Edit Ad — ${editAd?.name}` : "Create New Ad"}
      size="lg"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit(handleFormSubmit)}
            loading={loading}
          >
            {isEdit ? "Save Changes" : "Create Ad"}
          </Button>
        </>
      }
    >
      <div className="max-h-[65vh] overflow-y-auto pr-1 space-y-4">
        {/* Internal Name */}
        <div>
          <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
            Internal Name <span className="text-brand-red">*</span>
          </label>
          <input
            {...register("name")}
            type="text"
            placeholder="e.g. Summer Promo Banner"
            className={cn("input-base", errors.name && "border-brand-red")}
          />
          {errors.name ? (
            <p className="text-xs text-brand-red mt-1">{errors.name.message}</p>
          ) : (
            <p className="text-[11px] text-light-text-3 dark:text-dark-text-3 mt-1">
              Used only in admin panel — not shown to users
            </p>
          )}
        </div>

        {/* Placement */}
        <div>
          <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
            Show on <span className="text-brand-red">*</span>
          </label>
          <select {...register("placement")} className="input-base">
            {AD_PLACEMENTS.map((p) => (
              <option key={p} value={p}>
                {AD_PLACEMENT_LABELS[p]}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-light-text-3 dark:text-dark-text-3 mt-1">
            &quot;All screens&quot; shows this ad everywhere ads appear in the app.
            Home feed shows up to 3 ads at a time; extra ads rotate on each app open.
          </p>
        </div>

        {/* Schedule (optional) */}
        <div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
                Start date{" "}
                <span className="text-light-text-3 dark:text-dark-text-3 font-normal">(optional)</span>
              </label>
              <input
                {...register("startDate")}
                type="date"
                max={endDate || undefined}
                className="input-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
                End date{" "}
                <span className="text-light-text-3 dark:text-dark-text-3 font-normal">(optional)</span>
              </label>
              <input
                {...register("endDate")}
                type="date"
                min={startDate || undefined}
                className={cn("input-base", errors.endDate && "border-brand-red")}
              />
            </div>
          </div>
          {errors.endDate ? (
            <p className="text-xs text-brand-red mt-1">{errors.endDate.message}</p>
          ) : (
            <p className="text-[11px] text-light-text-3 dark:text-dark-text-3 mt-1">
              IST, inclusive: runs from 00:00 on the start date to 23:59 on the end date.
              Leave empty to run until you turn the ad off. The ad must also be active.
            </p>
          )}
        </div>

        {/* Image Upload */}
        <div>
          <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
            Ad Image <span className="text-brand-red">*</span>
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />

          {!imageUrl && !isUploading && (
            <div
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors duration-150",
                "border-light-border dark:border-dark-border hover:border-brand-purple/50",
                imageError && "border-brand-red"
              )}
            >
              <Upload size={22} className="text-light-text-3 dark:text-dark-text-3" />
              <p className="text-[13px] font-medium text-light-text-2 dark:text-dark-text-2">
                Click to upload image
              </p>
              <p className="text-[11px] text-light-text-3 dark:text-dark-text-3 text-center max-w-md">
                Banner image 1200x400 (3:1), JPG/PNG/WebP, under 300 KB. Keep important
                content in the middle: the top corners show the Sponsored tag and close
                button, the bottom corners show the buttons.
              </p>
            </div>
          )}

          {isUploading && (
            <div className="border-2 border-dashed border-brand-purple/50 rounded-xl p-8 flex flex-col items-center justify-center gap-2">
              <Loader2 size={22} className="text-brand-purple animate-spin" />
              <p className="text-[13px] font-medium text-light-text-2 dark:text-dark-text-2">
                Uploading...
              </p>
            </div>
          )}

          {imageUrl && !isUploading && (
            <div className="relative rounded-xl overflow-hidden" style={{ aspectRatio: "3/1" }}>
              <img
                src={imageUrl}
                alt="Ad preview"
                className="w-full h-full object-cover"
                onLoad={handlePreviewLoad}
              />
              <button
                type="button"
                onClick={removeImage}
                className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/60 flex items-center justify-center text-white hover:bg-black/80 transition-colors"
              >
                <X size={13} />
              </button>
            </div>
          )}

          {uploadError && (
            <p className="text-xs text-brand-red mt-1">{uploadError}</p>
          )}
          {imageError && !uploadError && (
            <p className="text-xs text-brand-red mt-1">{imageError}</p>
          )}
          {imageUrl && !isUploading && (
            <p className="text-[11px] text-light-text-3 dark:text-dark-text-3 mt-1">
              Preview at 3:1. Keep important content in the middle: the top corners show the
              Sponsored tag and close button, the bottom corners show the buttons.
            </p>
          )}
          {[sizeWarning, ratioWarning].filter(Boolean).map((w) => (
            <p
              key={w}
              className="flex items-start gap-1.5 text-[12px] text-orange-700 dark:text-brand-orange mt-1.5"
            >
              <AlertTriangle size={13} className="shrink-0 mt-px" />
              <span>{w}</span>
            </p>
          ))}
        </div>

        {/* Title (optional) */}
        <div>
          <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
            Title{" "}
            <span className="text-light-text-3 dark:text-dark-text-3 font-normal">
              (optional)
            </span>
          </label>
          <input
            {...register("title")}
            type="text"
            placeholder="e.g. Summer Sale — 30% Off!"
            className="input-base"
          />
        </div>

        {/* Description (optional) */}
        <div>
          <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
            Description{" "}
            <span className="text-light-text-3 dark:text-dark-text-3 font-normal">
              (optional)
            </span>
          </label>
          <textarea
            {...register("description")}
            rows={2}
            placeholder="Short description shown below the ad title in the app..."
            className="input-base resize-none"
          />
        </div>

        {/* Redirect URL */}
        <div>
          <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
            Redirect URL{" "}
            <span className="text-light-text-3 dark:text-dark-text-3 font-normal">
              (optional if WhatsApp button is on)
            </span>
          </label>
          <input
            {...register("redirectUrl")}
            type="url"
            placeholder="https://example.com/promo"
            className={cn("input-base", errors.redirectUrl && "border-brand-red")}
          />
          {errors.redirectUrl && (
            <p className="text-xs text-brand-red mt-1">
              {errors.redirectUrl.message}
            </p>
          )}
        </div>

        {/* WhatsApp button (optional) */}
        <div className="rounded-xl border border-light-border dark:border-dark-border p-3 space-y-3">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              {...register("whatsappEnabled")}
              className="h-4 w-4 accent-green-600"
            />
            <span className="text-sm font-medium text-light-text dark:text-dark-text">
              Add WhatsApp button
            </span>
            <span className="text-sm text-light-text-3 dark:text-dark-text-3">(optional)</span>
          </label>

          {whatsappEnabled && (
            <>
              <div>
                <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
                  WhatsApp number <span className="text-brand-red">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-light-text-2 dark:text-dark-text-2">+91</span>
                  <input
                    {...register("whatsappNumber")}
                    type="tel"
                    inputMode="numeric"
                    placeholder="9607024225"
                    className={cn("input-base", errors.whatsappNumber && "border-brand-red")}
                  />
                </div>
                {errors.whatsappNumber && (
                  <p className="text-xs text-brand-red mt-1">{errors.whatsappNumber.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
                  Button label{" "}
                  <span className="text-light-text-3 dark:text-dark-text-3 font-normal">
                    (optional, max 20)
                  </span>
                </label>
                <input
                  {...register("whatsappLabel")}
                  type="text"
                  maxLength={20}
                  placeholder="Chat on WhatsApp"
                  className={cn("input-base", errors.whatsappLabel && "border-brand-red")}
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {WA_LABEL_PICKS.map((pick) => (
                    <button
                      key={pick}
                      type="button"
                      onClick={() => setValue("whatsappLabel", pick, { shouldValidate: true })}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium border border-light-border dark:border-dark-border text-light-text-2 dark:text-dark-text-2 hover:border-green-600 hover:text-green-700 transition-colors"
                    >
                      {pick}
                    </button>
                  ))}
                </div>
                {errors.whatsappLabel ? (
                  <p className="text-xs text-brand-red mt-1">{errors.whatsappLabel.message}</p>
                ) : (
                  <p className="text-[11px] text-light-text-3 dark:text-dark-text-3 mt-1">
                    Empty = &quot;Chat on WhatsApp&quot; (shown in the user&apos;s app language)
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1.5">
                  Pre-filled message{" "}
                  <span className="text-light-text-3 dark:text-dark-text-3 font-normal">
                    (optional, max 300)
                  </span>
                </label>
                <textarea
                  {...register("whatsappMessage")}
                  rows={2}
                  maxLength={300}
                  placeholder="Hi, I saw your ad on QuickCab."
                  className={cn("input-base resize-none", errors.whatsappMessage && "border-brand-red")}
                />
                {errors.whatsappMessage ? (
                  <p className="text-xs text-brand-red mt-1">{errors.whatsappMessage.message}</p>
                ) : (
                  <p className="text-[11px] text-light-text-3 dark:text-dark-text-3 mt-1">
                    Empty = &quot;Hi, I saw your ad on QuickCab.&quot;
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
