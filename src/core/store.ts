/** Atomic JSON storage for plugin-owned data below a workspace's .study directory. */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { StudyTree } from '../contract/types.ts'
import { createEmptyTree } from './tree.ts'

export class StudyStoreError extends Error {
  constructor(message: string, readonly path: string) {
    super(message)
    this.name = 'StudyStoreError'
  }
}

/**
 * Read a JSON file; return undefined when it does not exist.
 * @param file - Absolute path.
 * @returns Parsed value or undefined.
 */
export async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new StudyStoreError(`failed to read ${file}: ${String(error)}`, file)
  }
}

/**
 * Atomically replace a JSON file through a temporary sibling and rename.
 * @param file - Absolute path.
 * @param value - JSON-serializable value.
 */
export async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temp, JSON.stringify(value, null, 2) + '\n', 'utf8')
  await rename(temp, file)
}

/** File-backed session-tree storage for one workspace root. */
export class StudyStore {
  constructor(readonly root: string) {}

  get studyDir(): string {
    return join(this.root, '.study')
  }

  private treeFile(mainSessionId: string): string {
    return join(this.studyDir, 'trees', `${mainSessionId}.json`)
  }

  /**
   * Read one main session's tree, or create an empty v2 tree when absent/legacy.
   * Legacy v1 maps (cards) are reset to an empty v2 tree; the plugin is unreleased.
   * @param mainSessionId - Main conversation id.
   * @returns The stored or freshly created tree.
   */
  async readTree(mainSessionId: string): Promise<StudyTree> {
    const value = await readJson<StudyTree & { version?: number }>(this.treeFile(mainSessionId))
    if (value === undefined || value.version !== 2 || !Array.isArray(value.nodes)) {
      return createEmptyTree(mainSessionId)
    }
    return value
  }

  /**
   * Store one session's tree.
   * @param tree - Tree value.
   */
  async saveTree(tree: StudyTree): Promise<void> {
    await writeJsonAtomic(this.treeFile(tree.mainSessionId), tree)
  }
}