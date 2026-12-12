"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, Sparkles, X } from "lucide-react";
import { fetcher, apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Modal } from "@/components/ui/modal";
import { useNavbar } from "@/components/NavbarContext";

// The dashboard's own origin: with an empty list the backend rejects every widget token,
// which breaks the chat preview for projects created without a website.
const DEFAULT_ORIGIN = "https://contextly.live";

type Project = {
  id: string;
  name: string;
  allowed_origins: string[];
  usage: Record<string, number>;
};

export default function ProjectsPage() {
  const { setTitle, setBackHref, setProjectName } = useNavbar();
  const router = useRouter();
  const normalizeOrigin = (value: string) => {
    const trimmed = value.trim().replace(/\/+$/, "");
    if (!trimmed) return trimmed;
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
    if (trimmed.startsWith("localhost") || trimmed.startsWith("127.0.0.1")) {
      return `http://${trimmed}`;
    }
    return `https://${trimmed}`;
  };

  const { data: projects, error, isLoading, mutate } = useSWR<Project[]>("/projects", fetcher);

  const [name, setName] = useState("");
  const [origin, setOrigin] = useState("");
  const [createError, setCreateError] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    setTitle("Projects");
    setBackHref(null);
    setProjectName(null);
  }, [setTitle, setBackHref, setProjectName]);

  useEffect(() => {
    async function fetchPlan() {
      try {
        const token = localStorage.getItem("rag_user_token");
        if (!token) return;
        const data = await apiRequest<{ plan: string }>("/billing/plan", { token });
        setPlan(data.plan);
      } catch {
        // silently fail
      }
    }
    fetchPlan();
  }, []);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    setCreateError("");
    const token = localStorage.getItem("rag_user_token");
    if (!token) return;
    try {
      setCreatingProject(true);
      const normalizedOrigin = normalizeOrigin(origin);
      const created = await fetcher<{ id: string; name: string }>("/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          allowed_origins: [normalizedOrigin || DEFAULT_ORIGIN],
        }),
      });
      setName("");
      setOrigin("");
      setIsModalOpen(false);
      mutate();
      router.push(`/projects/${created.id}?title=${encodeURIComponent(created.name)}`);
    } catch (err) {
      setCreateError((err as Error).message);
    } finally {
      setCreatingProject(false);
    }
  }

  return (
    <div className="bg-background selection:bg-primary/10 min-h-screen">
      <main className="animate-fade-in mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-8 lg:px-12">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Your chatbots</h1>
            <p className="text-muted-foreground">Each chatbot answers from its own content.</p>
          </div>
          <Button onClick={() => setIsModalOpen(true)} className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            New chatbot
          </Button>
        </div>

        {plan === "free" && !bannerDismissed && (
          <div className="border-primary/20 bg-primary/5 mb-6 flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                <Sparkles className="text-primary h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">Unlock more with Pro</p>
                <p className="text-muted-foreground text-xs text-pretty">
                  Get 5 projects, 2M tokens, and priority support — ₹499/month
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <Button size="sm" asChild>
                <Link href="/billing">Upgrade</Link>
              </Button>
              <button
                onClick={() => setBannerDismissed(true)}
                className="text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md p-1 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-[140px] rounded-xl" />
            <Skeleton className="h-[140px] rounded-xl" />
            <Skeleton className="h-[140px] rounded-xl" />
          </div>
        ) : error ? (
          <div className="bg-destructive/10 text-destructive flex flex-col gap-3 rounded-lg p-4">
            <p>Failed to load projects: {error.message}</p>
            <Button variant="outline" size="sm" onClick={() => mutate()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects?.map((project) => (
              <Link
                key={project.id}
                href={`/projects/${project.id}?title=${encodeURIComponent(project.name)}`}
                className="group bg-card hover:border-primary/40 flex items-center justify-between gap-4 rounded-xl border p-5 transition-colors"
              >
                <div className="min-w-0">
                  <h3 className="truncate font-semibold tracking-tight">{project.name}</h3>
                  <p className="text-muted-foreground truncate text-sm">
                    {project.allowed_origins?.[0]?.replace(/^https?:\/\//, "") || "No website yet"}
                  </p>
                </div>
                <ArrowRight className="text-muted-foreground group-hover:text-primary h-4 w-4 shrink-0 transition-colors" />
              </Link>
            ))}
            {projects?.length === 0 && (
              <div className="bg-card col-span-full rounded-xl border p-8 sm:p-10">
                <h3 className="text-xl font-semibold tracking-tight">
                  Make your first chatbot in three steps
                </h3>
                <ol className="text-muted-foreground mt-5 space-y-3 text-sm">
                  <li className="flex gap-3">
                    <span className="text-foreground font-medium">1.</span> Give it a name
                  </li>
                  <li className="flex gap-3">
                    <span className="text-foreground font-medium">2.</span> Paste a link or upload
                    your docs
                  </li>
                  <li className="flex gap-3">
                    <span className="text-foreground font-medium">3.</span> Try it, then copy one
                    line of code onto your website
                  </li>
                </ol>
                <Button className="mt-6" onClick={() => setIsModalOpen(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  Create your chatbot
                </Button>
              </div>
            )}
          </div>
        )}

        <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="New chatbot">
          <form onSubmit={createProject} className="grid gap-6">
            <div className="grid gap-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Help center"
                required
                disabled={creatingProject}
                className="col-span-3"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="origin">Your website (optional)</Label>
              <Input
                id="origin"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                onBlur={() => setOrigin(normalizeOrigin(origin))}
                placeholder="yoursite.com"
                disabled={creatingProject}
                className="col-span-3"
              />
              <p className="text-muted-foreground text-[0.8rem]">
                Where you will put the chatbot. You can skip this and add it later.
              </p>
            </div>
            {createError && (
              <p className="text-destructive bg-destructive/10 rounded-md p-2 text-sm">
                {createError}
              </p>
            )}
            <div className="mt-2 flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                disabled={creatingProject}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creatingProject}>
                {creatingProject ? "Creating…" : "Create chatbot"}
              </Button>
            </div>
          </form>
        </Modal>
      </main>
    </div>
  );
}
