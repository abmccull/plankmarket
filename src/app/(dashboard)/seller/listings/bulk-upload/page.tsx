"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import { trpc } from "@/lib/trpc/client";
import { ProGate } from "@/components/pro-gate";
import { parseListingsCsv, type ParsedListingRow, type CsvRowError } from "@/lib/csv/parse-listings";
import { CSV_COLUMNS } from "@/lib/constants/csv-columns";
import { useBulkUploadStore } from "@/lib/stores/bulk-upload-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatCurrency, getErrorMessage } from "@/lib/utils";
import {
  Upload,
  Download,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/stores/auth-store";

type PageState = "upload" | "preview" | "submitting";

export default function BulkUploadPage() {
  const router = useRouter();
  const setBatch = useBulkUploadStore((s) => s.setBatch);
  const bindSeller = useBulkUploadStore((s) => s.bindSeller);
  const { user } = useAuthStore();
  const utils = trpc.useUtils();

  const [state, setState] = useState<PageState>("upload");
  const [validRows, setValidRows] = useState<
    Array<{ csvRow: number; data: ParsedListingRow }>
  >([]);
  const [errors, setErrors] = useState<CsvRowError[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [requestStorageKey, setRequestStorageKey] = useState<string | null>(null);
  const requiresVerification =
    !!user &&
    user.role !== "admin" &&
    user.verificationStatus !== "verified";

  useEffect(() => {
    if (user?.id) {
      bindSeller(user.id);
    }
  }, [user?.id, bindSeller]);

  const bulkCreateMutation = trpc.listing.bulkCreate.useMutation({
    onSuccess: async (data) => {
      if (requestStorageKey && typeof window !== "undefined") {
        try {
          window.localStorage.removeItem(requestStorageKey);
        } catch {
          // Ignore storage errors
        }
      }
      setRequestStorageKey(null);
      setRequestId(null);
      setBatch(
        data.batchId,
        data.listings.map((l) => ({
          ...l,
          hasPhotos: false,
          mediaCount: 0,
        })),
        user?.id ?? null
      );
      await Promise.all([
        utils.listing.getMyListings.invalidate(),
        utils.listing.getSellerStats.invalidate(),
      ]);
      toast.success(`${data.count} draft listing${data.count !== 1 ? "s" : ""} created`);
      router.push("/seller/listings/bulk-upload/photos");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Failed to create listings"));
      setState("preview");
    },
  });

  useEffect(() => {
    if (!requiresVerification) return;

    toast.error("Verification is required before creating listings.");
    router.replace("/seller/verification");
  }, [requiresVerification, router]);

  const userId = user?.id;

  const handleFile = useCallback(async (file: File) => {
    try {
      const result = await parseListingsCsv(file);
      if (!userId) throw new Error("Sign in before importing listings");
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(result.validRows))
      );
      const fingerprint = Array.from(new Uint8Array(digest), (value) =>
        value.toString(16).padStart(2, "0")
      ).join("");
      const storageKey = `plankmarket-import:${userId}:${fingerprint}`;
      const id =
        (typeof window !== "undefined"
          ? window.localStorage.getItem(storageKey)
          : null) ?? crypto.randomUUID();
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, id);
      }
      setRequestStorageKey(storageKey);
      setRequestId(id);

      const invalidRowSet = new Set(result.errors.map((e) => e.row));
      const originalValidRowNumbers: number[] = [];
      for (let r = 1; r <= result.totalRows; r++) {
        if (!invalidRowSet.has(r)) {
          originalValidRowNumbers.push(r);
        }
      }

      setValidRows(
        result.validRows.map((rowData, idx) => ({
          csvRow: originalValidRowNumbers[idx] ?? idx + 1,
          data: rowData,
        }))
      );
      setErrors(result.errors);
      setWarnings(result.warnings ?? []);
      setTotalRows(result.totalRows);

      if (result.totalRows === 0) {
        toast.error("CSV file is empty");
        return;
      }

      setState("preview");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to parse CSV"));
    }
  }, [userId]);

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        void handleFile(acceptedFiles[0]);
      }
    },
    [handleFile]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "text/csv": [".csv"] },
    maxFiles: 1,
    disabled: state === "submitting",
  });

  const errorsByRow = errors.reduce<Record<number, CsvRowError[]>>((acc, err) => {
    if (!acc[err.row]) acc[err.row] = [];
    acc[err.row].push(err);
    return acc;
  }, {});

  // Combine valid and invalid rows sorted by original 1-based CSV row number
  const previewRows: Array<
    | { kind: "valid"; csvRow: number; data: ParsedListingRow }
    | { kind: "invalid"; csvRow: number; rowErrors: CsvRowError[] }
  > = [
    ...validRows.map((r) => ({ kind: "valid" as const, ...r })),
    ...Object.entries(errorsByRow).map(([rowNum, rowErrors]) => ({
      kind: "invalid" as const,
      csvRow: Number(rowNum),
      rowErrors,
    })),
  ].sort((a, b) => a.csvRow - b.csvRow);

  const handleRemoveInvalid = () => {
    const invalidRowNumbers = new Set(errors.map((e) => e.row));
    setErrors([]);
    setTotalRows(validRows.length);
    toast.success(`Removed ${invalidRowNumbers.size} invalid row${invalidRowNumbers.size !== 1 ? "s" : ""}`);
  };

  const handleSubmit = () => {
    if (errors.length) {
      toast.error("Correct or remove invalid rows before importing");
      return;
    }
    if (validRows.length === 0) {
      toast.error("No valid rows to submit");
      return;
    }
    setState("submitting");
    const id = requestId ?? crypto.randomUUID();
    setRequestId(id);
    bulkCreateMutation.mutate({
      requestId: id,
      rows: validRows.map((r) => r.data),
    });
  };

  const handleReset = () => {
    setState("upload");
    setValidRows([]);
    setWarnings([]);
    setErrors([]);
    setTotalRows(0);
    setRequestId(null);
    if (requestStorageKey && typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(requestStorageKey);
      } catch {
        // Ignore storage errors
      }
    }
    setRequestStorageKey(null);
  };

  if (requiresVerification) {
    return null;
  }

  return (
    <ProGate feature="Bulk CSV Import">
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Bulk Upload</h1>
          <p className="mt-1 text-muted-foreground">
            Upload a CSV file to create multiple draft listings at once
          </p>
        </div>

        {state === "upload" && (
          <div className="space-y-6">
            {/* Download template */}
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 p-4">
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Need a template?</p>
                <p className="text-xs text-muted-foreground">
                  Download our CSV template with the correct column headers and an example row.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <a href="/templates/bulk-listing-template.csv" download>
                  <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                  Download Template
                </a>
              </Button>
            </div>

            {/* Dropzone */}
            <div
              {...getRootProps()}
              className={`cursor-pointer rounded-lg border-2 border-dashed p-12 text-center transition-colors ${
                isDragActive
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/25 hover:border-primary/50"
              }`}
            >
              <input {...getInputProps()} aria-label="Upload CSV file" />
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Upload className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
              </div>
              <p className="mb-1 text-sm font-medium">
                {isDragActive ? "Drop CSV file here" : "Drag and drop a CSV file, or click to select"}
              </p>
              <p className="text-xs text-muted-foreground">
                CSV files only, up to 100 rows
              </p>
            </div>

            {/* Column reference */}
            <details className="rounded-lg border p-4">
              <summary className="cursor-pointer text-sm font-medium">
                Column Reference ({CSV_COLUMNS.filter((c) => c.required).length} required, {CSV_COLUMNS.filter((c) => !c.required).length} optional)
              </summary>
              <div className="mt-3 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Column</TableHead>
                      <TableHead>Required</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Valid Values</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {CSV_COLUMNS.map((col) => (
                      <TableRow key={col.key}>
                        <TableCell className="font-mono text-xs">{col.key}</TableCell>
                        <TableCell>
                          {col.required ? (
                            <Badge variant="default">Required</Badge>
                          ) : (
                            <Badge variant="secondary">Optional</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">{col.description}</TableCell>
                        <TableCell className="text-xs">
                          {col.validValues?.join(", ") || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </details>
          </div>
        )}

        {(state === "preview" || state === "submitting") && warnings.length > 0 && (
          <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-medium">Some columns will be ignored</p>
            {warnings.map((warning) => (
              <p key={warning} className="mt-1">{warning}</p>
            ))}
          </div>
        )}
        {(state === "preview" || state === "submitting") && (
          <div className="space-y-4">
            {/* Summary bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span className="text-sm font-medium">{validRows.length} valid</span>
                </div>
                {errors.length > 0 && (
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
                    <span className="text-sm font-medium">
                      {new Set(errors.map((e) => e.row)).size} invalid
                    </span>
                  </div>
                )}
                <span className="text-xs text-muted-foreground">
                  {totalRows} total row{totalRows !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {errors.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRemoveInvalid}
                    disabled={state === "submitting"}
                  >
                    <Trash2 className="mr-2 h-3 w-3" aria-hidden="true" />
                    Remove Invalid Rows
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleReset}
                  disabled={state === "submitting"}
                >
                  <RotateCcw className="mr-2 h-3 w-3" aria-hidden="true" />
                  Re-upload
                </Button>
              </div>
            </div>

            {/* Preview table */}
            <div className="overflow-auto rounded-lg border">
              <TooltipProvider>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">CSV Row</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Material</TableHead>
                      <TableHead className="text-right">Sq Ft</TableHead>
                      <TableHead className="text-right">Price/SqFt</TableHead>
                      <TableHead>Condition</TableHead>
                      <TableHead>ZIP</TableHead>
                      <TableHead className="text-right">MOQ</TableHead>
                      <TableHead className="w-20">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewRows.map((entry) =>
                      entry.kind === "valid" ? (
                        <TableRow key={`valid-${entry.csvRow}`}>
                          <TableCell className="text-muted-foreground tabular-nums">
                            {entry.csvRow}
                          </TableCell>
                          <TableCell className="max-w-[200px] truncate font-medium">
                            {entry.data.title}
                          </TableCell>
                          <TableCell>{entry.data.materialType}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {entry.data.totalSqFt.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatCurrency(entry.data.askPricePerSqFt)}
                          </TableCell>
                          <TableCell>{entry.data.condition}</TableCell>
                          <TableCell>{entry.data.locationZip}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {entry.data.moq}{" "}
                            {entry.data.moqUnit === "pallets" ? "plt" : "sf"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="success">Valid</Badge>
                          </TableCell>
                        </TableRow>
                      ) : (
                        <TableRow
                          key={`err-${entry.csvRow}`}
                          className="bg-destructive/5"
                        >
                          <TableCell className="text-muted-foreground tabular-nums">
                            {entry.csvRow}
                          </TableCell>
                          <TableCell colSpan={7} className="text-xs text-destructive">
                            {entry.rowErrors
                              .map((e) => `${e.field}: ${e.message}`)
                              .join("; ")}
                          </TableCell>
                          <TableCell>
                            <Tooltip>
                              <TooltipTrigger>
                                <Badge variant="destructive">Invalid</Badge>
                              </TooltipTrigger>
                              <TooltipContent>
                                <ul className="space-y-1">
                                  {entry.rowErrors.map((e, j) => (
                                    <li key={j}>
                                      <strong>{e.field}:</strong> {e.message}
                                    </li>
                                  ))}
                                </ul>
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      )
                    )}
                  </TableBody>
                </Table>
              </TooltipProvider>
            </div>

            {/* Submit */}
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={validRows.length === 0 || errors.length > 0 || state === "submitting"}
                size="lg"
              >
                {state === "submitting" ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating {validRows.length} Draft{validRows.length !== 1 ? "s" : ""}...
                  </>
                ) : (
                  <>
                    Create {validRows.length} Draft Listing{validRows.length !== 1 ? "s" : ""}
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </ProGate>
  );
}
