"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { trpc } from "@/lib/trpc/client";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import {
  submitVerificationSchema,
  type SubmitVerificationInput,
} from "@/lib/validators/auth";
import {
  VERIFICATION_BUCKET,
  MAX_VERIFICATION_BYTES,
  VERIFICATION_MIME_TYPES,
  verificationDocumentId,
  verificationDocumentHref,
} from "@/lib/verification-documents";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryErrorState } from "@/components/ui/state-panel";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

const fields = [
  ["businessWebsite", "Business website"],
  ["businessAddress", "Business address"],
  ["businessCity", "City"],
  ["businessState", "State"],
  ["businessZip", "ZIP code"],
  ["einTaxId", "EIN (XX-XXXXXXX)"],
] as const;

export function VerificationForm() {
  const { user, setUser } = useAuthStore();
  const profile = trpc.auth.getProfile.useQuery();
  const draft = trpc.auth.getVerificationDraft.useQuery();
  const utils = trpc.useUtils();
  const [version, setVersion] = useState<Date | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    getValues,
    formState: { errors, isDirty },
  } = useForm<SubmitVerificationInput>({
    resolver: zodResolver(submitVerificationSchema),
  });

  useEffect(() => {
    if (draft.data && !initialized) {
      reset(draft.data);
      setVersion(draft.data.updatedAt);
      setInitialized(true);
    }
  }, [draft.data, initialized, reset]);

  const save = trpc.auth.saveVerificationDraft.useMutation();
  const submit = trpc.auth.submitVerificationDraft.useMutation();
  const prepare = trpc.verificationDocument.prepare.useMutation();
  const complete = trpc.verificationDocument.complete.useMutation();
  const document = watch("verificationDocUrl") ?? "";
  const hasDocument = Boolean(verificationDocumentId(document));
  const busy = uploading || save.isPending || submit.isPending;

  async function persist() {
    const snapshot = getValues();
    const saved = await save.mutateAsync({
      ...snapshot,
      currentStep: 3,
      expectedUpdatedAt: version,
    });
    setVersion(saved.updatedAt);
    reset(snapshot);
    return saved;
  }

  async function upload(file: File) {
    if (
      !(VERIFICATION_MIME_TYPES as readonly string[]).includes(file.type) ||
      file.size > MAX_VERIFICATION_BYTES ||
      !file.size
    ) {
      setProblem("Choose a PDF, JPEG or PNG up to 10 MB.");
      return;
    }
    setUploading(true);
    setProblem(null);
    try {
      const intent = await prepare.mutateAsync({
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type as (typeof VERIFICATION_MIME_TYPES)[number],
      });
      const { error } = await createClient()
        .storage.from(VERIFICATION_BUCKET)
        .uploadToSignedUrl(intent.path, intent.token, file, {
          contentType: file.type,
        });
      if (error) {
        throw new Error(
          "Upload failed. Your saved details are unchanged; try again.",
        );
      }
      const result = await complete.mutateAsync({ id: intent.id });
      setValue("verificationDocUrl", result.reference, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setUploadedFileName(file.name);
      toast.success(`Uploaded ${file.name}`);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  if (profile.isLoading || draft.isLoading) {
    return (
      <Card className="max-w-xl">
        <CardContent className="flex items-center gap-3 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          <p role="status">Loading your saved verification…</p>
        </CardContent>
      </Card>
    );
  }

  if (profile.isError || draft.isError || !profile.data || !draft.data) {
    return (
      <div className="max-w-xl">
        <QueryErrorState
          title="We could not load your saved verification"
          description="Your document and details are unchanged. Check your connection and try again."
          onRetry={() => void Promise.all([profile.refetch(), draft.refetch()])}
          isRetrying={profile.isFetching || draft.isFetching}
        />
      </div>
    );
  }

  if (
    profile.data.verificationStatus === "pending" ||
    profile.data.verificationStatus === "verified"
  ) {
    const isVerified = profile.data.verificationStatus === "verified";
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              {isVerified ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : (
                <Clock className="h-5 w-5 text-amber-600" />
              )}
              Business verification
            </span>
            <Badge variant={isVerified ? "success" : "warning"}>
              {isVerified ? "Verified" : "Under review"}
            </Badge>
          </CardTitle>
          <CardDescription>
            {isVerified
              ? "Your business is verified. All marketplace transaction workflows are unlocked."
              : "Your documents have been received and are under review by our verification team."}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const rejectionReason =
    profile.data.verificationStatus === "rejected"
      ? profile.data.verificationNotes?.trim() || null
      : null;

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          Business verification
        </CardTitle>
        <CardDescription>
          Save your details securely and return later. Upload one supporting
          document; only you and authorized reviewers can access it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {profile.data.verificationStatus === "rejected" && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">
                Your previous verification submission was rejected
              </p>
              <p>
                {rejectionReason ||
                  "Please review your business details, upload an updated supporting document, and resubmit."}
              </p>
            </div>
          </div>
        )}

        {problem && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive space-y-2"
          >
            <p>{problem}</p>
            {save.error?.data?.code === "CONFLICT" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  void draft.refetch().then((result) => {
                    if (result.data) {
                      reset(result.data);
                      setVersion(result.data.updatedAt);
                      setProblem(null);
                      setInitialized(true);
                    }
                  })
                }
              >
                Reload saved version (discard these edits)
              </Button>
            )}
          </div>
        )}

        <form
          className="space-y-4"
          onSubmit={handleSubmit(async () => {
            setProblem(null);
            try {
              await persist();
              await submit.mutateAsync();
              if (user) {
                setUser({
                  ...user,
                  verificationStatus: "pending",
                });
              }
              await Promise.all([
                utils.auth.getProfile.invalidate(),
                utils.auth.getSession.invalidate(),
                utils.auth.getOnboardingProgress.invalidate(),
              ]);
              toast.success("Verification submitted for review");
            } catch (e) {
              setProblem(e instanceof Error ? e.message : "Could not submit");
            }
          })}
        >
          <fieldset disabled={busy} className="space-y-4">
            {fields.map(([name, label]) => (
              <div key={name} className="space-y-1.5">
                <Label htmlFor={name}>
                  {label}
                  {name === "businessWebsite" && profile.data.role === "buyer"
                    ? " (optional)"
                    : ""}
                </Label>
                <Input
                  id={name}
                  {...register(name)}
                  aria-invalid={!!errors[name]}
                />
                {errors[name] && (
                  <p role="alert" className="text-sm text-destructive">
                    {errors[name]?.message}
                  </p>
                )}
              </div>
            ))}

            <div className="space-y-2">
              <Label htmlFor="verification-file">
                Business license or supporting document
              </Label>
              <Input
                id="verification-file"
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void upload(file);
                  e.target.value = "";
                }}
              />
              <p className="text-xs text-muted-foreground">
                PDF, JPEG, or PNG; maximum 10 MB.
              </p>
              {hasDocument && (
                <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-primary" />
                    <span className="truncate">
                      {uploadedFileName ?? "Supporting document uploaded"}
                    </span>
                  </span>
                  <a
                    href={verificationDocumentHref(document)}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 text-xs font-medium text-primary underline underline-offset-4"
                  >
                    View uploaded document
                  </a>
                </div>
              )}
              {errors.verificationDocUrl && (
                <p role="alert" className="text-sm text-destructive">
                  Upload a supporting document.
                </p>
              )}
            </div>

            <div className="space-y-2 pt-2">
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!initialized || !isDirty}
                  onClick={() =>
                    void persist()
                      .then(() => toast.success("Draft saved"))
                      .catch((e) => setProblem(e.message))
                  }
                >
                  {save.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Save draft
                </Button>
                <Button
                  type="submit"
                  disabled={!initialized || !hasDocument}
                >
                  {submit.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Submit for review
                </Button>
              </div>
              {initialized && !hasDocument && (
                <p className="text-xs text-muted-foreground">
                  Upload a business license or supporting document above to
                  enable submission.
                </p>
              )}
            </div>
          </fieldset>
          {uploading && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Loader2 className="h-4 w-4 animate-spin" />
              Uploading and checking your document…
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

