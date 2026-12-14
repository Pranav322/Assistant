"use client";

import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  AlertCircle,
  Check,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";

import CopyBlock from "@/components/CopyBlock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TabsContent } from "@/components/ui/tabs";
import { apiRequest } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import type { ApiKey, Source } from "../types";

type Props = {
  projectId: string;
  widgetBaseUrl: string;
  apiBaseUrl: string;
  embedMode: "popup" | "embedded";
  allowedOrigins: string[];
  // Step 1: content
  uploading: boolean;
  fileInputKey: number;
  selectedFile: File | null;
  setSelectedFile: (file: File | null) => void;
  uploadFile: () => void;
  uploadProgress: number;
  fileUploadError: string;
  urlIngesting: boolean;
  ingestUrl: string;
  setIngestUrl: (value: string) => void;
  ingestUrlSubmit: () => void;
  urlIngestError: string;
  sources: Source[] | undefined;
  openDeleteModal: (source: Source) => void;
  deletingSourceId: string | null;
  // Step 3: embed
  createKey: (e: FormEvent) => void;
  creatingKey: boolean;
  keyError: string;
  freshKey: ApiKey | null;
  hasKeys: boolean;
  goToAdvanced: () => void;
};

type SlugData = {
  slug: string | null;
  public_chat_enabled: boolean;
  public_url: string | null;
};

function Step({
  n,
  title,
  hint,
  done,
  locked,
  children,
}: {
  n: number;
  title: string;
  hint: string;
  done?: boolean;
  locked?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn("bg-card rounded-xl border p-6", locked && "opacity-60")}>
      <div className="mb-5 flex items-start gap-4">
        <div
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-medium",
            done ? "bg-primary text-primary-foreground border-primary" : "text-muted-foreground"
          )}
        >
          {done ? <Check className="h-4 w-4" /> : n}
        </div>
        <div className="min-w-0">
          <h2 className="text-lg leading-8 font-semibold tracking-tight">{title}</h2>
          <p className="text-muted-foreground text-sm">{hint}</p>
        </div>
      </div>
      <div className="sm:pl-12">{children}</div>
    </section>
  );
}

function sourceLabel(s: Source) {
  return s.metadata.filename || s.metadata.source_url || s.content_hash.slice(0, 8);
}

function statusText(s: Source) {
  if (s.status === "completed") return "Ready";
  if (s.status === "failed") return s.metadata.error ? `Failed: ${s.metadata.error}` : "Failed";
  const pct = s.progress?.percent;
  return pct !== undefined ? `Reading ${pct}%` : "Reading";
}

export function SetupTab(props: Props) {
  const {
    projectId,
    widgetBaseUrl,
    apiBaseUrl,
    embedMode,
    allowedOrigins,
    uploading,
    fileInputKey,
    selectedFile,
    setSelectedFile,
    uploadFile,
    uploadProgress,
    fileUploadError,
    urlIngesting,
    ingestUrl,
    setIngestUrl,
    ingestUrlSubmit,
    urlIngestError,
    sources,
    openDeleteModal,
    deletingSourceId,
    createKey,
    creatingKey,
    keyError,
    freshKey,
    hasKeys,
    goToAdvanced,
  } = props;

  const [slugData, setSlugData] = useState<SlugData | null>(null);

  useEffect(() => {
    async function load() {
      const token = getToken();
      if (!token) return;
      try {
        setSlugData(
          await apiRequest<SlugData>(`/projects/${projectId}/slug`, { method: "GET", token })
        );
      } catch {
        // non-critical: step 2 falls back to a plain message
      }
    }
    void load();
  }, [projectId]);

  const list = sources ?? [];
  const readyCount = list.filter((s) => s.status === "completed").length;
  const busy = list.some((s) => ["pending", "processing"].includes(s.status));
  const hasContent = readyCount > 0;

  const publicUrl = slugData?.public_chat_enabled ? slugData.public_url : null;

  const key = freshKey?.api_key;
  const snippet = `<script
  src="${widgetBaseUrl}/embed.js"
  data-project-id="${projectId}"
  data-api-base-url="${apiBaseUrl}"
  data-api-key="${key || "YOUR_API_KEY"}"${embedMode !== "popup" ? `\n  data-mode="${embedMode}"` : ""}
  defer
></script>`;

  return (
    <TabsContent value="setup" className="space-y-6">
      <Step
        n={1}
        title="Add your content"
        hint="Paste a link to your docs or upload files. Your chatbot answers only from this."
        done={hasContent}
      >
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={ingestUrl}
              onChange={(e) => setIngestUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") ingestUrlSubmit();
              }}
              placeholder="https://yoursite.com/docs"
              className="h-10"
              aria-label="Website link"
            />
            <Button onClick={ingestUrlSubmit} disabled={urlIngesting || !ingestUrl.trim()}>
              {urlIngesting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add link"}
            </Button>
          </div>
          {urlIngestError && (
            <p className="text-destructive flex items-center gap-2 text-sm">
              <AlertCircle className="h-4 w-4 shrink-0" /> {urlIngestError}
            </p>
          )}

          <div className="text-muted-foreground flex items-center gap-3 text-xs">
            <span className="bg-border h-px flex-1" /> or <span className="bg-border h-px flex-1" />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="border-input bg-background hover:border-primary/50 flex h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm transition-colors">
              <Upload className="text-muted-foreground h-4 w-4 shrink-0" />
              <span className={cn("truncate", !selectedFile && "text-muted-foreground")}>
                {selectedFile?.name || "Choose a PDF, text or Markdown file"}
              </span>
              <input
                key={fileInputKey}
                type="file"
                accept=".pdf,.txt,.md,.markdown"
                className="sr-only"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </label>
            <Button onClick={uploadFile} disabled={uploading || !selectedFile} variant="outline">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Upload file"}
            </Button>
          </div>
          {uploading && (
            <div className="bg-secondary h-1.5 w-full overflow-hidden rounded-full">
              <div
                className="bg-primary h-1.5 rounded-full transition-[width] duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}
          {fileUploadError && (
            <p className="text-destructive flex items-center gap-2 text-sm">
              <AlertCircle className="h-4 w-4 shrink-0" /> {fileUploadError}
            </p>
          )}

          {list.length > 0 && (
            <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
              {list.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  {s.type === "url" ? (
                    <Globe className="text-muted-foreground h-4 w-4 shrink-0" />
                  ) : (
                    <FileText className="text-muted-foreground h-4 w-4 shrink-0" />
                  )}
                  <span className="min-w-0 flex-1 truncate" title={sourceLabel(s)}>
                    {sourceLabel(s)}
                  </span>
                  <span
                    className={cn(
                      "flex shrink-0 items-center gap-1.5 text-xs",
                      s.status === "completed" && "text-primary",
                      s.status === "failed" && "text-destructive",
                      !["completed", "failed"].includes(s.status) && "text-muted-foreground"
                    )}
                  >
                    {!["completed", "failed"].includes(s.status) && (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    {statusText(s)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive h-8 w-8 shrink-0"
                    onClick={() => openDeleteModal(s)}
                    disabled={deletingSourceId === s.id}
                    aria-label={`Remove ${sourceLabel(s)}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Step>

      <Step
        n={2}
        title="Try your chatbot"
        hint={
          hasContent
            ? "Ask it something from your content. This page is also a link you can share."
            : busy
              ? "Reading your content. This usually takes under a minute."
              : "Add something in step 1 first."
        }
        done={false}
        locked={!hasContent}
      >
        {publicUrl ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              {hasContent ? (
                <Button asChild>
                  <a href={publicUrl} target="_blank" rel="noopener noreferrer">
                    Open chatbot <ExternalLink className="ml-2 h-4 w-4" />
                  </a>
                </Button>
              ) : (
                <Button disabled>
                  Open chatbot <ExternalLink className="ml-2 h-4 w-4" />
                </Button>
              )}
              <Button
                variant="outline"
                disabled={!hasContent}
                onClick={() => {
                  void navigator.clipboard.writeText(publicUrl);
                  toast.success("Link copied");
                }}
              >
                Copy link
              </Button>
            </div>
            <p className="text-muted-foreground truncate font-mono text-xs">{publicUrl}</p>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            {slugData && !slugData.public_chat_enabled
              ? "The share link is turned off. Turn it on under Advanced."
              : "Preparing your link…"}
          </p>
        )}
      </Step>

      <Step
        n={3}
        title="Add it to your website"
        hint="Create your embed code, then paste it just before </body> on your site."
        done={Boolean(key)}
        locked={!hasContent}
      >
        <div className="space-y-4">
          {key ? (
            <>
              <CopyBlock value={snippet} className="text-xs" />
              <p className="text-muted-foreground text-xs">
                This code contains your secret key and is shown once. Copy it now.
              </p>
            </>
          ) : (
            <form onSubmit={createKey}>
              <Button type="submit" disabled={creatingKey || !hasContent}>
                {creatingKey ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {hasKeys ? "Create new embed code" : "Create embed code"}
              </Button>
            </form>
          )}
          {keyError && <p className="text-destructive text-sm">{keyError}</p>}
          <p className="text-muted-foreground text-xs">
            Works on {allowedOrigins.length ? allowedOrigins.join(", ") : "no websites yet"}.{" "}
            <button type="button" onClick={goToAdvanced} className="text-primary underline">
              Add more websites
            </button>
          </p>
        </div>
      </Step>
    </TabsContent>
  );
}
