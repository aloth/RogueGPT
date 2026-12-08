"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Database,
  ExternalLink,
  FileText,
  X,
} from "lucide-react";
import {
  PUBLICATIONS,
  PUBLICATIONS_PAGE_URL,
  type PublicationEntry,
} from "@/lib/publications";

interface PapersModalProps {
  open: boolean;
  onClose: () => void;
}

function badgeClasses(tone: PublicationEntry["badgeTone"]): string {
  switch (tone) {
    case "primary":
      return "bg-orange-500/15 text-orange-300 border-orange-500/35";
    case "accent":
      return "bg-sky-500/15 text-sky-300 border-sky-500/35";
    case "secondary":
      return "bg-violet-500/15 text-violet-300 border-violet-500/35";
    case "dataset":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/35";
  }
}

export default function PapersModal({ open, onClose }: PapersModalProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedBibtexId, setExpandedBibtexId] = useState<string | null>(
    "joss-2026"
  );

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const copyBibtex = async (entry: PublicationEntry) => {
    try {
      await navigator.clipboard.writeText(entry.bibtex);
      setCopiedId(entry.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === entry.id ? null : current));
      }, 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = entry.bibtex;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopiedId(entry.id);
        window.setTimeout(() => {
          setCopiedId((current) => (current === entry.id ? null : current));
        }, 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="papers-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl shadow-black/70">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800/90 bg-[#0d0d10] px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-orange-500/30 bg-orange-500/15 text-orange-400">
                <BookOpen className="h-4 w-4" />
              </div>
              <div>
                <h2
                  id="papers-modal-title"
                  className="text-base font-semibold tracking-tight text-white"
                >
                  Papers &amp; Cite RogueGPT
                </h2>
                <p className="text-xs text-zinc-400">
                  Peer-reviewed 2026 publications and archived Zenodo dataset with verified DOIs and BibTeX.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Papers and Cite modal"
            className="rounded-lg border border-zinc-800 bg-zinc-900/80 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Publication List */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-6 py-5">
          {PUBLICATIONS.map((entry) => {
            const isCopied = copiedId === entry.id;
            const isExpanded = expandedBibtexId === entry.id;
            const Icon = entry.kind === "dataset" ? Database : FileText;

            return (
              <article
                key={entry.id}
                className="rounded-xl border border-zinc-800/90 bg-[#16161a] p-4 transition hover:border-zinc-700/90"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${badgeClasses(entry.badgeTone)}`}
                      >
                        <Icon className="h-3 w-3" />
                        {entry.badge}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold leading-snug text-zinc-100">
                      {entry.title}
                    </h3>

                    <p className="text-xs text-zinc-400">
                      {entry.authors} ·{" "}
                      <span className="text-zinc-300">{entry.venue}</span>
                    </p>

                    <p className="text-xs leading-relaxed text-zinc-400">
                      {entry.summary}
                    </p>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyBibtex(entry)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        isCopied
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "border-orange-500/35 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Copied BibTeX
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy BibTeX
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBibtexId(isExpanded ? null : entry.id)
                      }
                      className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 transition hover:border-zinc-700 hover:text-white cursor-pointer"
                    >
                      {isExpanded ? "Hide BibTeX" : "View BibTeX"}
                    </button>
                  </div>
                </div>

                {/* Links Row */}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-2.5 text-xs">
                  <a
                    href={entry.doiUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#111114] px-2 py-1 font-mono text-[11px] text-orange-300 transition hover:border-orange-500/40 hover:text-orange-200"
                  >
                    DOI: {entry.doi}
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  {entry.conceptDoi && entry.conceptDoiUrl && (
                    <a
                      href={entry.conceptDoiUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#111114] px-2 py-1 font-mono text-[11px] text-emerald-300 transition hover:border-emerald-500/40 hover:text-emerald-200"
                    >
                      Concept DOI: {entry.conceptDoi}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}

                  {entry.arxivUrl && (
                    <a
                      href={entry.arxivUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#111114] px-2 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                    >
                      arXiv Preprint
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {/* Expandable BibTeX Code Block */}
                {isExpanded && (
                  <pre className="mt-3 overflow-x-auto rounded-lg border border-zinc-800 bg-[#0b0b0e] p-3 font-mono text-[11.5px] leading-relaxed text-zinc-300">
                    <code>{entry.bibtex}</code>
                  </pre>
                )}
              </article>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/90 bg-[#0d0d10] px-6 py-3.5 text-xs text-zinc-400">
          <span>
            Part of the JudgeGPT &amp; CRED-1 News Authenticity Research Program.
          </span>
          <a
            href={PUBLICATIONS_PAGE_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-orange-300 transition hover:text-orange-200"
          >
            All publications at alexloth.com
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
