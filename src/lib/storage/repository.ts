import fs from "node:fs/promises";
import path from "node:path";
import type {
  CommentMessage,
  CommentThread,
  DesignDocument,
  ProjectSummary,
} from "@/types/document";
import { createBlankProject, createStarterProject } from "@/data/starter-project";

const DATA_DIR = path.join(process.cwd(), ".studio-data");
const PROJECTS_DIR = path.join(DATA_DIR, "projects");

async function ensureDirs() {
  await fs.mkdir(PROJECTS_DIR, { recursive: true });
}

function projectPath(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(PROJECTS_DIR, `${safe}.json`);
}

async function atomicWriteJson(filePath: string, data: unknown) {
  const tmp = `${filePath}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

export async function ensureSeeded(): Promise<void> {
  await ensureDirs();
  const files = await fs.readdir(PROJECTS_DIR);
  const jsonFiles = files.filter((f) => f.endsWith(".json"));
  if (jsonFiles.length === 0) {
    const starter = createStarterProject();
    await atomicWriteJson(projectPath(starter.id), starter);
  }
}

export async function listProjects(): Promise<ProjectSummary[]> {
  await ensureSeeded();
  const files = await fs.readdir(PROJECTS_DIR);
  const summaries: ProjectSummary[] = [];

  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    try {
      const raw = await fs.readFile(path.join(PROJECTS_DIR, file), "utf8");
      const doc = JSON.parse(raw) as DesignDocument;
      summaries.push({
        id: doc.id,
        name: doc.name,
        shareId: doc.shareId,
        updatedAt: doc.updatedAt,
        pageCount: doc.pages.length,
        componentCount: Object.keys(doc.components).length,
      });
    } catch {
      // Ignore corrupted entries
    }
  }

  return summaries.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function getProject(id: string): Promise<DesignDocument | null> {
  await ensureSeeded();
  try {
    const raw = await fs.readFile(projectPath(id), "utf8");
    return JSON.parse(raw) as DesignDocument;
  } catch {
    return null;
  }
}

export async function getDefaultProject(): Promise<DesignDocument> {
  await ensureSeeded();
  const list = await listProjects();
  if (list.length > 0) {
    const first = await getProject(list[0].id);
    if (first) return first;
  }
  const starter = createStarterProject();
  await saveProject(starter);
  return starter;
}

export async function getProjectByShareId(
  shareId: string
): Promise<DesignDocument | null> {
  await ensureSeeded();
  const files = await fs.readdir(PROJECTS_DIR);
  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    try {
      const raw = await fs.readFile(path.join(PROJECTS_DIR, file), "utf8");
      const doc = JSON.parse(raw) as DesignDocument;
      if (doc.shareId === shareId || doc.id === shareId) {
        return doc;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function saveProject(doc: DesignDocument): Promise<DesignDocument> {
  await ensureDirs();
  const updated: DesignDocument = {
    ...doc,
    updatedAt: new Date().toISOString(),
  };
  await atomicWriteJson(projectPath(updated.id), updated);
  return updated;
}

export async function createProject(
  mode: "starter" | "blank",
  name?: string
): Promise<DesignDocument> {
  const doc =
    mode === "starter"
      ? {
          ...createStarterProject(`proj-${Math.random().toString(36).slice(2, 9)}`),
          shareId: `share-${Math.random().toString(36).slice(2, 10)}`,
          name: name?.trim() || "Kinetic Studio Copy",
        }
      : createBlankProject(name?.trim() || "Untitled Studio Project");

  return saveProject(doc);
}

export async function deleteProject(id: string): Promise<boolean> {
  try {
    await fs.unlink(projectPath(id));
    return true;
  } catch {
    return false;
  }
}

export async function addCommentThreadByShareId(
  shareId: string,
  thread: CommentThread
): Promise<CommentThread[] | null> {
  const doc = await getProjectByShareId(shareId);
  if (!doc) return null;
  doc.comments = [...doc.comments, thread];
  await saveProject(doc);
  return doc.comments;
}

export async function addCommentReplyByShareId(
  shareId: string,
  threadId: string,
  message: CommentMessage
): Promise<CommentThread[] | null> {
  const doc = await getProjectByShareId(shareId);
  if (!doc) return null;
  doc.comments = doc.comments.map((t) =>
    t.id === threadId ? { ...t, messages: [...t.messages, message] } : t
  );
  await saveProject(doc);
  return doc.comments;
}

export async function setCommentResolvedByShareId(
  shareId: string,
  threadId: string,
  resolved: boolean
): Promise<CommentThread[] | null> {
  const doc = await getProjectByShareId(shareId);
  if (!doc) return null;
  doc.comments = doc.comments.map((t) =>
    t.id === threadId ? { ...t, resolved } : t
  );
  await saveProject(doc);
  return doc.comments;
}
