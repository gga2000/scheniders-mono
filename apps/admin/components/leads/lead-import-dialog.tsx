"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { EASE_CHROME } from "@/lib/animation-constants";
import { sendJson } from "@/lib/send-json";
import { leadImportRow, readLeadImportResult, type LeadImportOutcome } from "@/lib/lead-import";
import { PlatformChip } from "./lead-chips";
import { isValidIraqiPhone, normalizeIraqiPhone } from "./lead-phone";
import {
  X,
  Upload,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Check,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import type { LeadSourcePlatform } from "@/types/leads";

// ── Types ──────────────────────────────────────────────────────────────

interface LeadImportDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

type WizardStep = 1 | 2 | 3 | 4;

const LEAD_FIELDS = [
  { value: "merchant_name", label: "Merchant name" },
  { value: "platform", label: "Platform" },
  { value: "platform_url", label: "Platform URL" },
  { value: "handle", label: "Handle / Username" },
  { value: "follower_count", label: "Follower count" },
  { value: "management_name", label: "Management name" },
  { value: "management_info", label: "Management info" },
  { value: "page_phone", label: "Page phone" },
  { value: "avg_view_count", label: "Avg view count" },
  { value: "avg_like_count", label: "Avg like count" },
  { value: "avg_comments_count", label: "Avg comments count" },
  { value: "address", label: "Address" },
  { value: "city", label: "City" },
  { value: "priority", label: "Priority" },
  { value: "tags", label: "Tags (comma-separated)" },
  { value: "__skip__", label: "Skip this column" },
] as const;

type LeadFieldValue = (typeof LEAD_FIELDS)[number]["value"];

// Header similarity mapping for auto-detection
const HEADER_ALIASES: Record<string, LeadFieldValue> = {
  name: "merchant_name",
  merchant_name: "merchant_name",
  merchant: "merchant_name",
  business: "merchant_name",
  business_name: "merchant_name",
  store: "merchant_name",
  platform: "platform",
  source: "platform",
  platform_url: "platform_url",
  url: "platform_url",
  link: "platform_url",
  profile_url: "platform_url",
  handle: "handle",
  username: "handle",
  user_name: "handle",
  ig: "handle",
  ig_handle: "handle",
  instagram: "handle",
  instagram_handle: "handle",
  account: "handle",
  followers: "follower_count",
  follower_count: "follower_count",
  follower: "follower_count",
  management_name: "management_name",
  manager: "management_name",
  contact: "management_name",
  contact_name: "management_name",
  management_info: "management_info",
  manager_info: "management_info",
  phone: "page_phone",
  page_phone: "page_phone",
  phone_number: "page_phone",
  mobile: "page_phone",
  views: "avg_view_count",
  avg_views: "avg_view_count",
  avg_view_count: "avg_view_count",
  likes: "avg_like_count",
  avg_likes: "avg_like_count",
  avg_like_count: "avg_like_count",
  comments: "avg_comments_count",
  avg_comments: "avg_comments_count",
  avg_comments_count: "avg_comments_count",
  address: "address",
  location: "address",
  city: "city",
  priority: "priority",
  tags: "tags",
  tag: "tags",
};

interface ParsedRow {
  [key: string]: string;
}

interface ValidationResult {
  index: number;
  row: Record<string, string>;
  /** Why the server will not save this row; null when it will. The same rule as the server's (leadImportRow). */
  leftOut: string | null;
  platform: LeadSourcePlatform | null;
  /** Saved, but worth a look first. */
  warnings: string[];
}

function reviewRow(index: number, row: Record<string, string>, repeatedPhones: ReadonlySet<string>): ValidationResult {
  const read = leadImportRow(row);
  if (read.kind === "skip") return { index, row, leftOut: "No name", platform: null, warnings: [] };
  if (read.kind === "bad") return { index, row, leftOut: read.reason, platform: null, warnings: [] };
  const warnings: string[] = [];
  if (!row.platform?.trim()) warnings.push("No platform, saved as Other");
  const phone = row.page_phone?.trim();
  if (phone && !isValidIraqiPhone(phone)) warnings.push(`Phone "${phone}" is not an Iraqi mobile`);
  else if (phone && repeatedPhones.has(normalizeIraqiPhone(phone))) warnings.push("Same phone on another row");
  return { index, row, leftOut: null, platform: read.row.platform, warnings };
}

/** Phones that more than one row of the file has. */
function phonesOnTwoRows(rows: readonly Record<string, string>[]): Set<string> {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const row of rows) {
    const phone = normalizeIraqiPhone(row.page_phone ?? "");
    if (!phone) continue;
    if (seen.has(phone)) twice.add(phone);
    seen.add(phone);
  }
  return twice;
}

const rowsWord = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;

// ── CSV Parser ─────────────────────────────────────────────────────────

function parseCSV(text: string): { headers: string[]; rows: string[][] } {
  const lines: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      if (current.trim() || lines.length > 0) {
        lines.push(current);
      }
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) {
    lines.push(current);
  }

  if (lines.length === 0) return { headers: [], rows: [] };

  const splitRow = (line: string): string[] => {
    const fields: string[] = [];
    let field = "";
    let quoted = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === "," && !quoted) {
        fields.push(field.trim());
        field = "";
      } else {
        field += ch;
      }
    }
    fields.push(field.trim());
    return fields;
  };

  const headers = splitRow(lines[0]);
  const rows = lines.slice(1).map(splitRow).filter((row) => row.some((cell) => cell.length > 0));

  return { headers, rows };
}

function autoDetectMapping(headers: string[]): Record<number, LeadFieldValue> {
  const mapping: Record<number, LeadFieldValue> = {};
  const usedFields = new Set<LeadFieldValue>();

  headers.forEach((header, index) => {
    const normalized = header.toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
    const match = HEADER_ALIASES[normalized];
    if (match && !usedFields.has(match)) {
      mapping[index] = match;
      usedFields.add(match);
    }
  });

  return mapping;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Step Indicator ─────────────────────────────────────────────────────

function StepIndicator({ currentStep }: { currentStep: WizardStep }) {
  const steps = [
    { num: 1, label: "Upload" },
    { num: 2, label: "Map" },
    { num: 3, label: "Review" },
    { num: 4, label: "Import" },
  ];

  return (
    <div className="flex items-center justify-center gap-0 px-6 py-4 border-b border-[var(--card-border)]">
      {steps.map((step, i) => (
        <div key={step.num} className="flex items-center">
          <div className="flex flex-col items-center gap-1">
            <div
              className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all",
                step.num < currentStep
                  ? "bg-foreground text-background"
                  : step.num === currentStep
                    ? "bg-foreground text-background ring-4 ring-foreground/20"
                    : "bg-[var(--foreground)]/10 text-[var(--muted)]"
              )}
            >
              {step.num < currentStep ? <Check className="w-4 h-4" /> : step.num}
            </div>
            <span
              className={cn(
                "text-xs font-semibold transition-colors",
                step.num <= currentStep ? "text-[var(--foreground)]" : "text-[var(--muted)]"
              )}
            >
              {step.label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div
              className={cn(
                "w-12 h-0.5 mx-2 mb-4 rounded-full transition-colors",
                step.num < currentStep ? "bg-foreground" : "bg-[var(--foreground)]/10"
              )}
            />
          )}
        </div>
      ))}
    </div>
  );
}

// ── Component ──────────────────────────────────────────────────────────

export function LeadImportDialog({ isOpen, onClose }: LeadImportDialogProps) {
  const [step, setStep] = useState<WizardStep>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

  // Step 1: Upload state
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 2: Column mapping
  const [columnMapping, setColumnMapping] = useState<Record<number, LeadFieldValue>>({});

  // Step 3: Validation
  const [validationResults, setValidationResults] = useState<ValidationResult[]>([]);

  // Step 4: Import
  const [importProgress, setImportProgress] = useState(0);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<LeadImportOutcome | null>(null);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setDirection(1);
      setFile(null);
      setHeaders([]);
      setRows([]);
      setIsDragging(false);
      setColumnMapping({});
      setValidationResults([]);
      setImportProgress(0);
      setIsImporting(false);
      setImportResult(null);
    }
  }, [isOpen]);

  // ── File handling ──────────────────────────────────────────────────

  const processFile = useCallback((f: File) => {
    setFile(f);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const { headers: h, rows: r } = parseCSV(text);
      setHeaders(h);
      setRows(r);
      const detectedMapping = autoDetectMapping(h);
      setColumnMapping(detectedMapping);
    };
    reader.readAsText(f);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile && (droppedFile.name.endsWith(".csv") || droppedFile.name.endsWith(".xlsx"))) {
        processFile(droppedFile);
      }
    },
    [processFile]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files?.[0];
      if (selected) processFile(selected);
    },
    [processFile]
  );

  // ── Navigation ─────────────────────────────────────────────────────

  const goNext = () => {
    if (step === 2) {
      // Validate before moving to step 3
      const results = buildValidationResults();
      setValidationResults(results);
    }
    setDirection(1);
    setStep((s) => Math.min(s + 1, 4) as WizardStep);
  };

  const goBack = () => {
    setDirection(-1);
    setStep((s) => Math.max(s - 1, 1) as WizardStep);
  };

  // ── Validation ─────────────────────────────────────────────────────

  const buildValidationResults = useCallback((): ValidationResult[] => {
    const mappedRows = rows.map((row) => {
      const mapped: Record<string, string> = {};
      headers.forEach((_, colIdx) => {
        const field = columnMapping[colIdx];
        if (field && field !== "__skip__") {
          mapped[field] = row[colIdx] || "";
        }
      });

      return mapped;
    });
    const repeated = phonesOnTwoRows(mappedRows);
    return mappedRows.map((row, index) => reviewRow(index, row, repeated));
  }, [rows, headers, columnMapping]);

  // ── Import ─────────────────────────────────────────────────────────

  const handleImport = async () => {
    setIsImporting(true);
    setImportProgress(0);

    // The rows go up as the text in the file. The server turns counts and tags
    // into what the database holds, and says which rows it could not read.
    const mappedLeads = validationResults.map((vr) => vr.row);

    // Simulate progress while the request is in flight
    const progressInterval = setInterval(() => {
      setImportProgress((p) => {
        if (p >= 90) return p;
        return p + Math.random() * 15;
      });
    }, 200);

    try {
      const answer = await sendJson("/api/leads/import", { leads: mappedLeads });

      clearInterval(progressInterval);
      setImportProgress(100);
      setImportResult(readLeadImportResult(answer.ok, answer.data, mappedLeads.length));
    } catch {
      clearInterval(progressInterval);
      setImportProgress(100);
      // No answer came back (the connection dropped): some rows may be saved, and the result says to look.
      setImportResult(readLeadImportResult(false, null, mappedLeads.length));
    } finally {
      setIsImporting(false);
    }
  };

  // ── Derived state ──────────────────────────────────────────────────

  const previewRows = useMemo(() => rows.slice(0, 3), [rows]);
  const leftOutCount = validationResults.filter((r) => r.leftOut !== null).length;
  const importCount = validationResults.length - leftOutCount;
  const warningCount = validationResults.filter((r) => r.warnings.length > 0).length;

  const slideVariants = {
    enter: (dir: number) => ({ x: dir > 0 ? 80 : -80, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir > 0 ? -80 : 80, opacity: 0 }),
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 !m-0 z-[200] bg-black/40 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 24 }}
            transition={{ duration: 0.2, ease: EASE_CHROME }}
            className="fixed inset-0 !m-0 z-[201] flex items-center justify-center p-4 pointer-events-none"
          >
            <div
              className="pointer-events-auto w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* ── Header ────────────────────────────────────── */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--card-border)]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-foreground/10 flex items-center justify-center">
                    <Upload className="w-5 h-5 text-foreground" />
                  </div>
                  <h2 className="text-lg font-bold text-[var(--foreground)]">
                    Import leads
                  </h2>
                </div>
                <button
                  onClick={onClose}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--foreground)]/5 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* ── Step Indicator ─────────────────────────────── */}
              <StepIndicator currentStep={step} />

              {/* ── Content Area ───────────────────────────────── */}
              <div className="flex-1 overflow-y-auto relative">
                <AnimatePresence mode="wait" custom={direction}>
                  {/* ── Step 1: Upload ────────────────────────── */}
                  {step === 1 && (
                    <motion.div
                      key="step-1"
                      custom={direction}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.2, ease: EASE_CHROME }}
                      className="px-6 py-6 space-y-5"
                    >
                      {/* Drop zone */}
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={handleDrop}
                        className={cn(
                          "relative flex flex-col items-center justify-center gap-4 p-10 rounded-2xl border-2 border-dashed transition-all cursor-pointer",
                          isDragging
                            ? "border-foreground bg-foreground/5"
                            : file
                              ? "border-emerald-500/50 bg-emerald-500/5"
                              : "border-[var(--card-border)] bg-[var(--foreground)]/[0.02] hover:border-[var(--foreground)]/20"
                        )}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".csv,.xlsx"
                          onChange={handleFileInput}
                          className="hidden"
                        />

                        {file ? (
                          <>
                            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 flex items-center justify-center">
                              <FileSpreadsheet className="w-7 h-7 text-[var(--ink-green)]" />
                            </div>
                            <div className="text-center">
                              <p className="text-sm font-semibold text-[var(--foreground)]">
                                {file.name}
                              </p>
                              <p className="text-xs text-[var(--muted)] mt-1">
                                {formatFileSize(file.size)} &middot; {rows.length} rows detected
                              </p>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setFile(null);
                                setHeaders([]);
                                setRows([]);
                                setColumnMapping({});
                              }}
                              className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                            >
                              Choose a different file
                            </button>
                          </>
                        ) : (
                          <>
                            <div className="w-14 h-14 rounded-2xl bg-[var(--foreground)]/5 flex items-center justify-center">
                              <Upload className="w-7 h-7 text-[var(--muted)]" />
                            </div>
                            <div className="text-center">
                              <p className="text-sm font-semibold text-[var(--foreground)]">
                                Drag and drop your file here
                              </p>
                              <p className="text-xs text-[var(--muted)] mt-1">
                                or click to browse. Supports .csv and .xlsx files
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                fileInputRef.current?.click();
                              }}
                              className="px-4 py-2 rounded-xl text-sm font-semibold border border-[var(--card-border)] text-[var(--foreground)] hover:bg-[var(--foreground)]/5 transition-colors"
                            >
                              Choose file
                            </button>
                          </>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {/* ── Step 2: Column Mapping ────────────────── */}
                  {step === 2 && (
                    <motion.div
                      key="step-2"
                      custom={direction}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.2, ease: EASE_CHROME }}
                      className="px-6 py-6 space-y-5"
                    >
                      {/* Preview Table */}
                      <div>
                        <h3 className="text-xs font-semibold text-[var(--muted)] mb-2">
                          Data preview (first 3 rows)
                        </h3>
                        <div className="overflow-x-auto rounded-xl border border-[var(--card-border)]">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="bg-[var(--foreground)]/[0.03]">
                                {headers.map((h, i) => (
                                  <th
                                    key={i}
                                    className="px-3 py-2 text-left font-semibold text-[var(--foreground)] border-b border-[var(--card-border)] whitespace-nowrap"
                                  >
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {previewRows.map((row, ri) => (
                                <tr key={ri} className="border-b border-[var(--card-border)] last:border-0">
                                  {headers.map((_, ci) => (
                                    <td
                                      key={ci}
                                      className="px-3 py-2 text-[var(--muted)] whitespace-nowrap max-w-[200px] truncate"
                                     title={row[ci] || "-"}>
                                      {row[ci] || "-"}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Column Mapping */}
                      <div>
                        <h3 className="text-xs font-semibold text-[var(--muted)] mb-2">
                          Column mapping
                        </h3>
                        <div className="space-y-2">
                          {headers.map((header, index) => (
                            <div
                              key={index}
                              className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[var(--foreground)]/[0.02] border border-[var(--card-border)]"
                            >
                              <span className="text-sm font-medium text-[var(--foreground)] min-w-[140px] truncate" title={header}>
                                {header}
                              </span>
                              <ChevronRight className="w-4 h-4 text-[var(--muted)] shrink-0" />
                              <select
                                value={columnMapping[index] || "__skip__"}
                                onChange={(e) => {
                                  setColumnMapping((prev) => ({
                                    ...prev,
                                    [index]: e.target.value as LeadFieldValue,
                                  }));
                                }}
                                className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--foreground)] text-sm focus:outline-none focus:ring-2 focus:ring-foreground/30 transition-shadow"
                              >
                                {LEAD_FIELDS.map((field) => (
                                  <option key={field.value} value={field.value}>
                                    {field.label}
                                  </option>
                                ))}
                              </select>
                              {columnMapping[index] && columnMapping[index] !== "__skip__" && (
                                <Check className="w-4 h-4 text-[var(--ink-green)] shrink-0" />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* ── Step 3: Review ────────────────────────── */}
                  {step === 3 && (
                    <motion.div
                      key="step-3"
                      custom={direction}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.2, ease: EASE_CHROME }}
                      className="px-6 py-6 space-y-5"
                    >
                      {/* Summary */}
                      <div className="flex items-center gap-4 px-4 py-3 rounded-xl bg-[var(--foreground)]/[0.03] border border-[var(--card-border)]">
                        <div className="text-center">
                          <div className="text-2xl font-bold text-[var(--foreground)]">
                            {validationResults.length}
                          </div>
                          <div className="text-xs text-[var(--muted)]">
                            Total
                          </div>
                        </div>
                        <div className="w-px h-8 bg-[var(--card-border)]" />
                        <div className="text-center">
                          <div className="text-2xl font-bold text-[var(--ink-green)]">{importCount}</div>
                          <div className="text-xs text-[var(--muted)]">
                            Will be imported
                          </div>
                        </div>
                        {leftOutCount > 0 && (
                          <>
                            <div className="w-px h-8 bg-[var(--card-border)]" />
                            <div className="text-center">
                              <div className="text-2xl font-bold text-[var(--ink-red)]">{leftOutCount}</div>
                              <div className="text-xs text-[var(--muted)]">
                                Left out
                              </div>
                            </div>
                          </>
                        )}
                        {warningCount > 0 && (
                          <>
                            <div className="w-px h-8 bg-[var(--card-border)]" />
                            <div className="text-center">
                              <div className="text-2xl font-bold text-[var(--ink-amber)]">{warningCount}</div>
                              <div className="text-xs text-[var(--muted)]">
                                To check
                              </div>
                            </div>
                          </>
                        )}
                        <div className="ml-auto">
                          <p className="text-sm font-semibold text-[var(--foreground)]">
                            {importCount} of {rowsWord(validationResults.length)} will be imported
                          </p>
                        </div>
                      </div>

                      {leftOutCount > 0 && (
                        <p className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-xs font-semibold text-[var(--ink-red)]">
                          <XCircle className="w-4 h-4 shrink-0" />
                          {rowsWord(leftOutCount)} will be left out. Fix {leftOutCount === 1 ? "it" : "them"} in the file and choose it again, or go on without.
                        </p>
                      )}

                      {/* Lead List */}
                      <div className="space-y-1.5 max-h-[300px] overflow-y-auto">
                        {validationResults.map((result) => (
                          <div
                            key={result.index}
                            className="flex items-center gap-3 px-3 py-2 rounded-lg border border-[var(--card-border)] bg-[var(--foreground)]/[0.01]"
                          >
                            {result.leftOut !== null ? (
                              <XCircle className="w-4 h-4 text-[var(--ink-red)] shrink-0" />
                            ) : result.warnings.length === 0 ? (
                              <CheckCircle2 className="w-4 h-4 text-[var(--ink-green)] shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-[var(--ink-amber)] shrink-0" />
                            )}
                            <span
                              className="text-sm text-[var(--foreground)] font-medium truncate name-dir min-w-0"
                              title={result.row.merchant_name || `Row ${result.index + 1}`}
                            >
                              {result.row.merchant_name || `Row ${result.index + 1}`}
                            </span>
                            {result.platform && (
                              <span className="shrink-0">
                                <PlatformChip platform={result.platform} size="sm" />
                              </span>
                            )}
                            {result.leftOut !== null ? (
                              <span className="ml-auto max-w-[60%] text-right text-xs font-semibold text-[var(--ink-red)]">
                                Left out: {result.leftOut}
                              </span>
                            ) : (
                              result.warnings.length > 0 && (
                                <span className="ml-auto max-w-[60%] text-right text-xs text-[var(--ink-amber)]">
                                  {result.warnings.join(". ")}
                                </span>
                              )
                            )}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {/* ── Step 4: Processing ────────────────────── */}
                  {step === 4 && (
                    <motion.div
                      key="step-4"
                      custom={direction}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.2, ease: EASE_CHROME }}
                      className="px-6 py-10 flex flex-col items-center justify-center gap-6"
                    >
                      {!importResult ? (
                        <>
                          {/* Progress */}
                          <div className="w-16 h-16 rounded-2xl bg-foreground/10 flex items-center justify-center">
                            <Loader2 className="w-8 h-8 text-foreground animate-spin" />
                          </div>
                          <div className="text-center">
                            <h3 className="text-base font-bold text-[var(--foreground)] mb-1">
                              Importing leads...
                            </h3>
                            <p className="text-xs text-[var(--muted)]">
                              Please wait while we process your data
                            </p>
                          </div>
                          <div className="w-full max-w-sm">
                            <div className="h-2 rounded-full bg-[var(--foreground)]/10 overflow-hidden">
                              <motion.div
                                className="h-full rounded-full bg-foreground"
                                initial={{ width: "0%" }}
                                animate={{ width: `${Math.min(importProgress, 100)}%` }}
                                transition={{ duration: 0.3, ease: "easeOut" }}
                              />
                            </div>
                            <p className="text-xs text-[var(--muted)] text-center mt-1.5">
                              {Math.round(importProgress)}%
                            </p>
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Result: the counts the server sent, and why rows failed */}
                          <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: [0, 1.15, 1] }}
                            transition={{ duration: 0.4, times: [0, 0.6, 1] }}
                            className={cn(
                              "w-16 h-16 rounded-2xl flex items-center justify-center",
                              importResult.created === 0
                                ? "bg-red-500/10"
                                : importResult.failed + importResult.skipped === 0
                                  ? "bg-emerald-500/10"
                                  : "bg-amber-500/10"
                            )}
                          >
                            {importResult.created === 0 ? (
                              <XCircle className="w-8 h-8 text-[var(--ink-red)]" />
                            ) : importResult.failed + importResult.skipped === 0 ? (
                              <CheckCircle2 className="w-8 h-8 text-[var(--ink-green)]" />
                            ) : (
                              <AlertTriangle className="w-8 h-8 text-[var(--ink-amber)]" />
                            )}
                          </motion.div>
                          <div className="text-center">
                            <h3 className="text-base font-bold text-[var(--foreground)] mb-1">
                              {importResult.created === 0 ? "No lead was imported" : "Import finished"}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 justify-center mt-2">
                              {importResult.created > 0 && (
                                <span className="flex items-center gap-1.5 text-sm text-[var(--ink-green)] font-semibold">
                                  <CheckCircle2 className="w-4 h-4" />
                                  {importResult.created} imported
                                </span>
                              )}
                              {importResult.skipped > 0 && (
                                <span className="flex items-center gap-1.5 text-sm text-[var(--ink-amber)] font-semibold">
                                  <AlertTriangle className="w-4 h-4" />
                                  {importResult.skipped} left out, no merchant name
                                </span>
                              )}
                              {importResult.failed > 0 && (
                                <span className="flex items-center gap-1.5 text-sm text-[var(--ink-red)] font-semibold">
                                  <XCircle className="w-4 h-4" />
                                  {importResult.failed} failed
                                </span>
                              )}
                            </div>
                          </div>
                          {importResult.problem && (
                            <p className="w-full max-w-md text-xs text-center text-[var(--ink-red)]">
                              {importResult.problem}
                            </p>
                          )}
                          {importResult.failures.length > 0 && (
                            <ul className="w-full max-w-md max-h-[160px] overflow-y-auto space-y-1 text-left">
                              {importResult.failures.map((failure) => (
                                <li
                                  key={failure.row}
                                  className="px-3 py-2 rounded-lg border border-[var(--card-border)] text-xs text-[var(--foreground)]"
                                >
                                  <span className="font-semibold">
                                    Row {failure.row}, {failure.name}:
                                  </span>{" "}
                                  <span className="text-[var(--muted)]">{failure.reason}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* ── Footer ────────────────────────────────────── */}
              <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--card-border)]">
                <div>
                  {step > 1 && step < 4 && (
                    <button
                      type="button"
                      onClick={goBack}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--foreground)]/5 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Back
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {step < 3 && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--foreground)]/5 transition-colors"
                    >
                      Cancel
                    </button>
                  )}

                  {step === 1 && (
                    <button
                      type="button"
                      onClick={goNext}
                      disabled={!file || rows.length === 0}
                      className={cn(
                        "flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                        "bg-foreground text-background hover:opacity-90",
                        "disabled:opacity-40 disabled:cursor-not-allowed"
                      )}
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}

                  {step === 2 && (
                    <button
                      type="button"
                      onClick={goNext}
                      disabled={
                        !Object.values(columnMapping).some((v) => v && v !== "__skip__")
                      }
                      className={cn(
                        "flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                        "bg-foreground text-background hover:opacity-90",
                        "disabled:opacity-40 disabled:cursor-not-allowed"
                      )}
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}

                  {step === 3 && (
                    <>
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--foreground)]/5 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          goNext();
                          // Start import after transition
                          setTimeout(() => handleImport(), 300);
                        }}
                        disabled={importCount === 0}
                        className={cn(
                          "flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                          "bg-foreground text-background hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                        )}
                      >
                        <Upload className="w-4 h-4" />
                        {importCount === 1 ? "Import 1 lead" : `Import ${importCount} leads`}
                      </button>
                    </>
                  )}

                  {step === 4 && importResult && (
                    <button
                      type="button"
                      onClick={onClose}
                      className={cn(
                        "flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                        "bg-foreground text-background hover:opacity-90"
                      )}
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
