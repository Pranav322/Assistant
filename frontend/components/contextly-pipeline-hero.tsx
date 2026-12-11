"use client";

import {
  Activity,
  AppWindow,
  Braces,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileType,
  Globe,
  MessageCircle,
} from "lucide-react";
import {
  RevopsPipelineHero,
  type PipelineNode,
  type QueryContact,
  type QueryPreset,
} from "@/components/ui/revops-pipeline-hero";
import { HomeHeroAuthCTA } from "@/components/marketing-auth";

// Contextly's real ingestion inputs (backend accepts PDF, URLs, and
// .md/.txt/.csv/.json/.xml) and real outputs (widget, hosted /chat page, API,
// Prometheus metrics). Statuses are illustrative demo copy.
const SOURCES: PipelineNode[] = [
  {
    id: "pdf",
    name: "PDF",
    role: "source",
    status: "42 pages indexed",
    category: "Uploads",
    icon: <FileText className="h-5 w-5 text-rose-500" />,
  },
  {
    id: "markdown",
    name: "Markdown",
    role: "source",
    status: "18 files",
    category: "Docs repo",
    icon: <FileCode2 className="h-5 w-5 text-slate-700 dark:text-slate-300" />,
  },
  {
    id: "url",
    name: "Website URL",
    role: "source",
    status: "robots.txt respected",
    category: "Fetched pages",
    icon: <Globe className="h-5 w-5 text-sky-500" />,
  },
  {
    id: "csv",
    name: "CSV / JSON",
    role: "source",
    status: "Parsed as text",
    category: "Structured data",
    icon: <FileSpreadsheet className="h-5 w-5 text-emerald-500" />,
  },
  {
    id: "text",
    name: "Plain text",
    role: "source",
    status: "Chunked + embedded",
    category: "Notes and FAQs",
    icon: <FileType className="h-5 w-5 text-amber-500" />,
  },
];

const DESTINATIONS: PipelineNode[] = [
  {
    id: "widget",
    name: "Chat widget",
    role: "destination",
    status: "One script tag",
    category: "Your website",
    icon: <MessageCircle className="text-primary h-5 w-5" />,
  },
  {
    id: "hosted",
    name: "Hosted chat page",
    role: "destination",
    status: "Shareable link",
    category: "contextly.live/chat",
    icon: <AppWindow className="h-5 w-5 text-slate-600 dark:text-slate-300" />,
  },
  {
    id: "api",
    name: "REST API",
    role: "destination",
    status: "API key auth",
    category: "Your backend",
    icon: <Braces className="h-5 w-5 text-orange-500" />,
  },
  {
    id: "metrics",
    name: "Metrics",
    role: "destination",
    status: "Prometheus + JSON logs",
    category: "Observability",
    icon: <Activity className="h-5 w-5 text-emerald-500" />,
  },
];

const DOC_TINTS: Record<string, string> = {
  pdf: "bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400",
  md: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  url: "bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400",
  csv: "bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400",
  txt: "bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400",
};

function doc(id: string, name: string, kind: keyof typeof DOC_TINTS, dimmed = false): QueryContact {
  const Icon =
    kind === "url"
      ? Globe
      : kind === "md"
        ? FileCode2
        : kind === "csv"
          ? FileSpreadsheet
          : FileText;
  return {
    id,
    name,
    company: "",
    lastSeen: "",
    dimmed,
    avatar: (
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${DOC_TINTS[kind]}`}
      >
        <Icon className="h-3 w-3" />
      </span>
    ),
  };
}

const PRESETS: QueryPreset[] = [
  {
    id: "refunds",
    label: "Refund policy",
    segments: [
      { text: "What's your " },
      { text: "refund window", bold: true },
      { text: " for " },
      { text: "annual plans", bold: true },
      { text: "?" },
    ],
    activeSourceIds: ["pdf", "markdown", "url"],
    activeDestinationIds: ["widget", "hosted"],
    answer: "Full refund within 30 days, then credit for unused months.",
    contacts: [
      doc("r1", "Refund_Policy.pdf", "pdf"),
      doc("r2", "billing.md", "md"),
      doc("r3", "/pricing", "url"),
      doc("r4", "terms.pdf", "pdf", true),
      doc("r5", "faq.txt", "txt", true),
    ],
  },
  {
    id: "api-limits",
    label: "API rate limits",
    segments: [
      { text: "How many " },
      { text: "requests per minute", bold: true },
      { text: " does the " },
      { text: "free API tier", bold: true },
      { text: " allow?" },
    ],
    activeSourceIds: ["markdown", "url", "csv"],
    activeDestinationIds: ["api", "metrics"],
    answer: "60 requests a minute on Free, 600 on Pro.",
    contacts: [
      doc("a1", "rate-limits.md", "md"),
      doc("a2", "/docs/api", "url"),
      doc("a3", "plans.csv", "csv"),
      doc("a4", "changelog.md", "md", true),
      doc("a5", "/status", "url", true),
    ],
  },
  {
    id: "shipping",
    label: "Shipping times",
    segments: [
      { text: "Do you " },
      { text: "ship to Canada", bold: true },
      { text: " and " },
      { text: "how long", bold: true },
      { text: " does it take?" },
    ],
    activeSourceIds: ["pdf", "csv", "text"],
    activeDestinationIds: ["widget", "hosted", "metrics"],
    answer: "Yes. 5–8 days standard, 2–3 days express.",
    contacts: [
      doc("s1", "Shipping_Guide.pdf", "pdf"),
      doc("s2", "zones.csv", "csv"),
      doc("s3", "faq.txt", "txt"),
      doc("s4", "/help/delivery", "url", true),
      doc("s5", "returns.md", "md", true),
    ],
  },
];

export function ContextlyPipelineHero() {
  return (
    <RevopsPipelineHero
      showNavbar={false}
      showPartnerStrip={false}
      headline={
        <>
          Turn any link or doc into a chatbot
          <br className="hidden md:block" />{" "}
          <span className="text-primary">that knows it all, in under a minute.</span>
        </>
      }
      subtitle="Paste a URL or upload your docs, and get a live chatbot on your website with one script tag. Every answer comes from your content, with sources."
      actions={<HomeHeroAuthCTA />}
      connectLabel="Ingest"
      syncLabel="Answer"
      showNodeLabels
      autoCycleMs={6000}
      resultsLabel="Answered from"
      sources={SOURCES}
      destinations={DESTINATIONS}
      presets={PRESETS}
      className="pb-16 lg:pb-20"
    />
  );
}
