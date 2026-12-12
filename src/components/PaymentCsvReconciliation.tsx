"use client";

import { ChangeEvent, useState } from "react";
import { toast } from "sonner";

type ReconciliationResult = {
  rowNumber: number;
  invoiceNumber: string;
  status: string;
  message: string;
};

type ReconciliationResponse = {
  mode: string;
  imported: number;
  alreadyPaid: number;
  rejected: number;
  results: ReconciliationResult[];
};

export function PaymentCsvReconciliation({
  canImport,
  onImported,
}: {
  canImport: boolean;
  onImported: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [results, setResults] = useState<ReconciliationResponse | null>(null);
  const [busy, setBusy] = useState(false);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    if (nextFile && nextFile.size > 512_000) {
      toast.error("CSV must be 500 KB or smaller.");
      event.target.value = "";
      return;
    }
    setFile(nextFile);
    setResults(null);
  }

  async function submit(mode: "preview" | "import") {
    if (!file) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/invoices/reconcile?mode=${mode}`, {
        method: "POST",
        headers: { "Content-Type": "text/csv; charset=utf-8" },
        body: await file.text(),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Reconciliation failed");
      setResults(data);
      if (mode === "import") {
        if (data.imported > 0) {
          toast.success(`${data.imported} payment(s) reconciled.`);
          onImported();
        } else {
          toast.info("No new payments were imported.");
        }
      } else {
        const ready = data.results.filter(
          (result: ReconciliationResult) => result.status === "ready"
        ).length;
        toast.success(`${ready} payment row(s) are ready to import.`);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Reconciliation failed"
      );
      setResults(null);
    } finally {
      setBusy(false);
    }
  }

  const readyCount =
    results?.results.filter((result) => result.status === "ready").length ?? 0;

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Reconcile payments from CSV
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Preview matches before importing. Partial payments are not supported;
          amounts must exactly match invoices.
        </p>
        <p className="mt-1 break-all font-mono text-[11px] text-slate-500 dark:text-slate-400">
          Columns: invoiceNumber,amount,paidAt,paymentMethod,referenceNo
          {" · "}paidAt must be YYYY-MM-DD or an ISO timestamp.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={chooseFile}
          disabled={!canImport || busy}
          className="max-w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold dark:text-slate-300 dark:file:bg-slate-800"
        />
        <button
          type="button"
          onClick={() => void submit("preview")}
          disabled={!file || !canImport || busy}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50 dark:border-slate-700"
        >
          {busy ? "Working..." : "Preview"}
        </button>
        {results?.mode === "preview" ? (
          <button
            type="button"
            onClick={() => void submit("import")}
            disabled={!canImport || busy || readyCount === 0}
            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Import {readyCount} ready
          </button>
        ) : null}
      </div>

      {results ? (
        <div className="space-y-2">
          {results.mode === "import" ? (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Imported {results.imported}; already paid {results.alreadyPaid};
              rejected {results.rejected}.
            </p>
          ) : null}
          <div className="max-h-56 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Invoice</th>
                  <th className="px-3 py-2">Result</th>
                  <th className="px-3 py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.results.map((result) => (
                  <tr key={`${result.rowNumber}-${result.invoiceNumber}`}>
                    <td className="px-3 py-2">{result.rowNumber}</td>
                    <td className="px-3 py-2 font-mono">
                      {result.invoiceNumber || "—"}
                    </td>
                    <td className="px-3 py-2 font-medium">{result.status}</td>
                    <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                      {result.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
