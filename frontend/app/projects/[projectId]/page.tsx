"use client";

import { useEffect, useState, useCallback } from "react";
import useSWR from "swr";
import { useParams, useSearchParams } from "next/navigation";
import { apiRequest, API_BASE_URL, fetcher } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNavbar } from "@/components/NavbarContext";
import { DeleteSourcesModals } from "./DeleteSourcesModals";
import { useIngestionStatusStream } from "./useIngestionStatusStream";
import { useProjectActions } from "./useProjectActions";
import { normalizeOrigin } from "./utils";
import { CustomizeTab } from "./tabs/CustomizeTab";
import { EmbedTab } from "./tabs/EmbedTab";
import { SetupTab } from "./tabs/SetupTab";
import { SettingsTab } from "./tabs/SettingsTab";
import type { ApiKey, IngestionStatusState, Project, Source } from "./types";

export default function ProjectDetailPage() {
  const { setTitle, setBackHref, setProjectName } = useNavbar();
  const params = useParams();
  const searchParams = useSearchParams();
  const projectId = params?.projectId as string;

  const { data: project } = useSWR<Project>(projectId ? `/projects/${projectId}` : null, fetcher);
  const { data: keys } = useSWR<ApiKey[]>(
    projectId ? `/projects/${projectId}/api-keys` : null,
    fetcher
  );
  const { data: sources } = useSWR<Source[]>(
    projectId ? `/projects/${projectId}/sources` : null,
    fetcher
  );
  const { data: usage } = useSWR<{ requests: number; tokens: number; limit?: number }>(
    projectId ? `/usage?project_id=${projectId}` : null,
    fetcher
  );

  const [newKeyName, setNewKeyName] = useState("");
  const [freshKey, setFreshKey] = useState<ApiKey | null>(null);
  const [error, setError] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [widgetToken, setWidgetToken] = useState<string | null>(null);
  const [tokenExpiresIn, setTokenExpiresIn] = useState<number | null>(null);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [tokenError, setTokenError] = useState("");

  // File Upload State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [fileUploadStatus, setFileUploadStatus] = useState<IngestionStatusState | null>(null);
  const [fileUploadError, setFileUploadError] = useState("");

  // URL Ingestion State
  const [ingestUrl, setIngestUrl] = useState("");
  const [urlIngesting, setUrlIngesting] = useState(false);
  const [urlIngestStatus, setUrlIngestStatus] = useState<IngestionStatusState | null>(null);
  const [urlIngestError, setUrlIngestError] = useState("");

  // Bulk Operations
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  const [deletingSourceId, setDeletingSourceId] = useState<string | null>(null);
  const [deletingProject, setDeletingProject] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [sourceToDelete, setSourceToDelete] = useState<Source | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

  // Allowed Origins Management State
  const [newOriginInput, setNewOriginInput] = useState("");
  const [isUpdatingOrigins, setIsUpdatingOrigins] = useState(false);
  const [originError, setOriginError] = useState("");

  // Embed Configuration State
  const [embedMode, setEmbedMode] = useState<"popup" | "embedded">("popup");

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [activeTab, setActiveTab] = useState("setup");

  // Branding & UX State
  const [botTitle, setBotTitle] = useState("");
  const [botColor, setBotColor] = useState("#0f766e");
  const [welcomeMessage, setWelcomeMessage] = useState("");
  const [starterQuestions, setStarterQuestions] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [isSavingBranding, setIsSavingBranding] = useState(false);
  const [brandingError, setBrandingError] = useState("");

  const { stopStatusStream } = useIngestionStatusStream({
    projectId,
    sources,
    fileUploadStatus,
    urlIngestStatus,
    setFileUploadStatus,
    setUrlIngestStatus,
  });

  // Set/reset navbar frame on mount/unmount.
  useEffect(() => {
    return () => {
      setTitle("Dashboard");
      setBackHref(null);
      setProjectName(null);
    };
  }, [setBackHref, setProjectName, setTitle]);

  // Sync title/tab from URL params.
  useEffect(() => {
    const titleFromUrl = searchParams.get("title");
    const tabFromUrl = searchParams.get("tab");
    if (titleFromUrl) {
      setTitle(titleFromUrl);
      setProjectName("Projects");
      setBackHref("/projects");
    }
    const legacyTabs: Record<string, string> = {
      "knowledge-base": "setup",
      embed: "advanced",
      settings: "advanced",
    };
    const nextTab = tabFromUrl ? (legacyTabs[tabFromUrl] ?? tabFromUrl) : null;
    if (nextTab && ["setup", "customize", "advanced"].includes(nextTab)) {
      setActiveTab(nextTab);
    }
  }, [searchParams, setBackHref, setProjectName, setTitle]);

  // Sync Navbar
  useEffect(() => {
    if (project) {
      setTitle(project.name);
      setProjectName("Projects");
      setBackHref("/projects");

      // Sync Branding State
      const s = project.settings || {};
      setBotTitle(s.title || "Assistant");
      setBotColor(s.primary_color || "#0f766e");
      setWelcomeMessage(s.welcome_message || "How can I help you today?");
      setStarterQuestions((s.starter_questions || []).join("\n"));
      setSystemPrompt(
        s.system_prompt || "You are a helpful assistant. Use the provided documents to answer."
      );
      setLogoUrl(s.logo_url || "");
      setEmbedMode(s.embed_mode || "popup");
    }
    return () => {
      setTitle("Dashboard");
      setBackHref(null);
      setProjectName(null);
    };
  }, [project, setTitle, setBackHref, setProjectName]);

  // Clear freshKey when tab changes or after 30 seconds
  useEffect(() => {
    setFreshKey(null);
  }, [activeTab]);

  useEffect(() => {
    if (freshKey?.api_key) {
      const timer = setTimeout(() => {
        setFreshKey(null);
      }, 30000); // Clear after 30 seconds
      return () => clearTimeout(timer);
    }
  }, [freshKey]);

  const generateWidgetToken = useCallback(async () => {
    setTokenError("");
    setWidgetToken(null);
    setTokenExpiresIn(null);
    const token = getToken();
    if (!token || !project) return;

    const apiBaseUrl = API_BASE_URL.replace(/\/$/, "");
    const isLocal = apiBaseUrl.includes("localhost") || apiBaseUrl.includes("127.0.0.1");
    const defaultOrigin = isLocal ? "http://localhost:3000" : "https://contextly.live";
    const originValue = normalizeOrigin(project.allowed_origins?.[0] || defaultOrigin);

    setTokenLoading(true);
    try {
      const data = await apiRequest<{ token: string; expires_in: number }>("/tokens/widget/user", {
        method: "POST",
        token,
        body: JSON.stringify({
          origin: originValue,
          project_id: projectId,
        }),
      });
      setWidgetToken(data.token);
      setTokenExpiresIn(data.expires_in);
    } catch (err) {
      const message = (err as Error).message;
      setTokenError(message.replace(/^Error:\s*/i, ""));
    } finally {
      setTokenLoading(false);
    }
  }, [project, projectId]);

  useEffect(() => {
    if (project && !widgetToken && !tokenLoading && !tokenError) {
      generateWidgetToken();
    }
  }, [project, tokenLoading, tokenError, generateWidgetToken, widgetToken]);

  const {
    triggerAutoSave,
    createKey,
    revokeKey,
    uploadFile,
    ingestUrlSubmit,
    confirmBulkDelete,
    openDeleteModal,
    confirmDeleteSource,
    deleteProject,
    handleAddOrigin,
    handleRemoveOrigin,
  } = useProjectActions({
    projectId,
    project,
    sources,
    currentPage,
    selectedSources,
    sourceToDelete,
    newKeyName,
    selectedFile,
    ingestUrl,
    newOriginInput,
    botTitle,
    botColor,
    welcomeMessage,
    starterQuestions,
    systemPrompt,
    logoUrl,
    embedMode,
    stopStatusStream,
    setError,
    setCreatingKey,
    setFreshKey,
    setNewKeyName,
    setUploading,
    setUploadProgress,
    setFileUploadStatus,
    setFileUploadError,
    setSelectedFile,
    setFileInputKey,
    setCurrentPage,
    setUrlIngesting,
    setUrlIngestStatus,
    setUrlIngestError,
    setIngestUrl,
    setSelectedSources,
    setIsBulkDeleting,
    setIsBulkDeleteModalOpen,
    setIsDeleteModalOpen,
    setSourceToDelete,
    setDeleteConfirmation,
    setDeletingSourceId,
    setDeletingProject,
    setOriginError,
    setIsUpdatingOrigins,
    setNewOriginInput,
    setIsSavingBranding,
    setBrandingError,
    setHasUnsavedChanges,
  });

  if (!project) {
    return (
      <div className="mx-auto w-full max-w-[1400px] space-y-6 px-6 py-10 sm:px-8 lg:px-12">
        <div className="space-y-2">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-4 w-1/4" />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-[200px]" />
          <Skeleton className="h-[200px]" />
        </div>
      </div>
    );
  }

  const apiBaseUrl = API_BASE_URL.replace(/\/$/, "");
  const isLocal = apiBaseUrl.includes("localhost") || apiBaseUrl.includes("127.0.0.1");
  const defaultOrigin = isLocal ? "http://localhost:3000" : "https://contextly.live";
  const originValue = normalizeOrigin(project.allowed_origins?.[0] || defaultOrigin);
  const widgetBaseUrl = (() => {
    const envWidget = process.env.NEXT_PUBLIC_WIDGET_BASE_URL;
    if (envWidget) {
      return envWidget.replace(/\/$/, "");
    }
    if (typeof window === "undefined") {
      return isLocal ? "http://localhost:3000" : "https://widget.contextly.live";
    }
    try {
      const current = new URL(window.location.origin);
      const host = current.host;
      if (host.startsWith("app.")) {
        return `${current.protocol}//widget.${host.slice(4)}`;
      }
      return current.origin;
    } catch {
      return isLocal ? "http://localhost:3000" : "https://widget.contextly.live";
    }
  })();

  const previewOrigin = originValue;
  const previewToken = widgetToken || "<WIDGET_TOKEN>";
  const previewSnippet = `${widgetBaseUrl}/widget?project_id=${project.id}&projectId=${project.id}&origin=${encodeURIComponent(previewOrigin)}&token=${previewToken}&mode=${embedMode}`;

  return (
    <div className="bg-muted/30 min-h-screen w-full max-w-[100vw] overflow-x-hidden pb-20">
      <main className="relative mx-auto w-full max-w-[1400px] overflow-hidden px-4 py-8 sm:px-8 lg:px-12">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-8">
          <div className="relative -mx-4 w-full overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            <TabsList className="bg-muted/50 inline-flex h-auto w-auto justify-start rounded-lg p-1">
              <TabsTrigger value="setup">Setup</TabsTrigger>
              <TabsTrigger value="customize">Look and feel</TabsTrigger>
              <TabsTrigger value="advanced">Advanced</TabsTrigger>
            </TabsList>
            {/* Mobile scroll indicator */}
            <div className="from-background pointer-events-none absolute top-0 right-0 bottom-2 w-8 bg-gradient-to-l to-transparent sm:hidden" />
          </div>

          <SetupTab
            projectId={project.id}
            widgetBaseUrl={widgetBaseUrl}
            embedMode={embedMode}
            allowedOrigins={project.allowed_origins ?? []}
            uploading={uploading}
            fileInputKey={fileInputKey}
            selectedFile={selectedFile}
            setSelectedFile={setSelectedFile}
            uploadFile={() => void uploadFile()}
            uploadProgress={uploadProgress}
            fileUploadError={fileUploadError}
            urlIngesting={urlIngesting}
            ingestUrl={ingestUrl}
            setIngestUrl={setIngestUrl}
            ingestUrlSubmit={() => void ingestUrlSubmit()}
            urlIngestError={urlIngestError}
            sources={sources}
            openDeleteModal={openDeleteModal}
            deletingSourceId={deletingSourceId}
            createKey={createKey}
            creatingKey={creatingKey}
            keyError={error}
            freshKey={freshKey}
            hasKeys={(keys ?? []).some((k) => !k.revoked_at)}
            goToAdvanced={() => setActiveTab("advanced")}
          />

          <EmbedTab
            projectId={project.id}
            newOriginInput={newOriginInput}
            setNewOriginInput={setNewOriginInput}
            handleAddOrigin={handleAddOrigin}
            isUpdatingOrigins={isUpdatingOrigins}
            originError={originError}
            allowedOrigins={project.allowed_origins}
            handleRemoveOrigin={handleRemoveOrigin}
            createKey={createKey}
            newKeyName={newKeyName}
            setNewKeyName={setNewKeyName}
            creatingKey={creatingKey}
            error={error}
            freshKey={freshKey}
            keys={keys}
            revokeKey={revokeKey}
          />

          <CustomizeTab
            hasUnsavedChanges={hasUnsavedChanges}
            isSavingBranding={isSavingBranding}
            embedMode={embedMode}
            setEmbedMode={setEmbedMode}
            triggerAutoSave={triggerAutoSave}
            botTitle={botTitle}
            setBotTitle={setBotTitle}
            botColor={botColor}
            setBotColor={setBotColor}
            welcomeMessage={welcomeMessage}
            setWelcomeMessage={setWelcomeMessage}
            logoUrl={logoUrl}
            setLogoUrl={setLogoUrl}
            starterQuestions={starterQuestions}
            setStarterQuestions={setStarterQuestions}
            systemPrompt={systemPrompt}
            setSystemPrompt={setSystemPrompt}
            brandingError={brandingError}
            tokenLoading={tokenLoading}
            tokenError={tokenError}
            widgetToken={widgetToken}
            previewSnippet={previewSnippet}
          />

          <SettingsTab
            usage={usage}
            deleteProject={() => void deleteProject()}
            deletingProject={deletingProject}
          />
        </Tabs>
        <DeleteSourcesModals
          isDeleteModalOpen={isDeleteModalOpen}
          onCloseDeleteModal={() => setIsDeleteModalOpen(false)}
          sourceToDelete={sourceToDelete}
          deleteConfirmation={deleteConfirmation}
          setDeleteConfirmation={setDeleteConfirmation}
          confirmDeleteSource={() => void confirmDeleteSource()}
          deletingSourceId={deletingSourceId}
          isBulkDeleteModalOpen={isBulkDeleteModalOpen}
          onCloseBulkDeleteModal={() => setIsBulkDeleteModalOpen(false)}
          selectedSourcesCount={selectedSources.length}
          isBulkDeleting={isBulkDeleting}
          confirmBulkDelete={() => void confirmBulkDelete()}
        />
      </main>
    </div>
  );
}
