/** Workspace directory listing merged with study projects for the manager tree. */
import { readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import type { StudyProject, StudyTreeDirectory } from '../contract/types.ts'

const SKIP = new Set(['.git', 'node_modules', '.study'])

/**
 * List a directory's immediate subdirectories and attach projects owned by each path.
 * @param root - Absolute workspace root.
 * @param path - Workspace-relative POSIX path ('' for root).
 * @param projects - All projects mapped by workspace-relative ownerDir.
 * @param depth - Remaining recursion depth; 0 lists only immediate projects.
 * @returns Tree node.
 */
export async function readTree(
  root: string,
  path: string,
  projects: readonly StudyProject[],
  depth: number,
): Promise<StudyTreeDirectory> {
  const absolute = path === '' ? root : join(root, ...path.split('/'))
  const name = path === '' ? root.split(sep).pop() ?? root : path.split('/').pop() ?? path
  const owned = projects.filter(project => project.ownerDir === path && project.archived !== true)
  if (depth <= 0) return { path, name, dirs: [], projects: owned }
  let entries: { name: string; isDirectory(): boolean }[]
  try {
    entries = await readdir(absolute, { withFileTypes: true })
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { path, name, dirs: [], projects: owned }
    throw error
  }
  const dirs: StudyTreeDirectory[] = []
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || SKIP.has(entry.name)) continue
    dirs.push(await readTree(root, path === '' ? entry.name : `${path}/${entry.name}`, projects, depth - 1))
  }
  dirs.sort((a, b) => a.name.localeCompare(b.name))
  return { path, name, dirs, projects: owned }
}

/**
 * Convert an absolute path inside the workspace root to a workspace-relative POSIX path.
 * @param root - Absolute workspace root.
 * @param absolute - Candidate absolute path.
 * @returns Relative path, or undefined when the path escapes the workspace.
 */
export function workspaceRelative(root: string, absolute: string): string | undefined {
  const rel = relative(root, absolute)
  if (rel === '') return ''
  if (rel.startsWith('..') || rel.includes(`..${sep}`)) return undefined
  return rel.split(sep).join('/')
}
