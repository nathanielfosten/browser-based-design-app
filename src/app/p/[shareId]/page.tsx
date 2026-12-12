import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Compass } from "lucide-react";
import { getProjectByShareId } from "@/lib/storage/repository";
import { ClientPrototypeViewer } from "@/components/prototype/ClientPrototypeViewer";

export const dynamic = "force-dynamic";

interface SharePageProps {
  params: Promise<{ shareId: string }>;
}

export async function generateMetadata({
  params,
}: SharePageProps): Promise<Metadata> {
  const { shareId } = await params;
  const project = await getProjectByShareId(shareId);
  if (!project) {
    return {
      title: "Prototype Not Found — Atelier",
    };
  }
  return {
    title: `${project.name} — Atelier Prototype`,
    description: `Interactive client review prototype for ${project.name}.`,
  };
}

export default async function SharePrototypePage({ params }: SharePageProps) {
  const { shareId } = await params;
  const project = await getProjectByShareId(shareId);

  if (!project) {
    return (
      <main className="flex min-h-screen w-screen items-center justify-center bg-[#0b0c0f] p-6 text-[#f2f4f8]">
        <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#12141a] p-8 text-center shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.08] bg-[#181b23] text-[#5e72ff]">
            <Compass className="h-5 w-5" />
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#666e7e]">
            404 · Share Link Unavailable
          </p>
          <h1 className="mt-2 text-[20px] font-semibold tracking-tight text-[#f2f4f8]">
            Prototype not found
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-[#9aa2b1]">
            The prototype link{" "}
            <span className="rounded bg-[#181b23] px-1.5 py-0.5 font-mono text-[11.5px] text-[#cbd2df]">
              /p/{shareId}
            </span>{" "}
            doesn&apos;t match an active project on this workspace.
          </p>

          <div className="mt-6 flex items-center justify-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg bg-[#5e72ff] px-4 py-2 text-[12.5px] font-medium text-white shadow-sm transition-colors hover:bg-[#6e80ff]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Atelier Studio</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <ClientPrototypeViewer initialDoc={project} />;
}
