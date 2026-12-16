/** Atomic JSON storage for plugin-owned data below a workspace's .study directory. */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { StudyMap, StudyProject } from '../contract/types.ts'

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

/** File-backed project and map storage for one workspace root. */
export class StudyStore {
  constructor(readonly root: string) {}

  get studyDir(): string {
    return join(this.root, '.study')
  }

  private get projectsFile(): string {
    return join(this.studyDir, 'projects.json')
  }

  /**
   * List all projects.
   * @returns Projects in stored order.
   */
  async listProjects(): Promise<StudyProject[]> {
    const value = await readJson<{ version?: number; projects?: StudyProject[] }>(this.projectsFile)
    return value?.projects ?? []
  }

  /**
   * Save the complete project list.
   * @param projects - New list.
   */
  async saveProjects(projects: StudyProject[]): Promise<void> {
    await writeJsonAtomic(this.projectsFile, { version: 1, projects })
  }

  /**
   * Read one session's learning map.
   * @param mainSessionId - Main conversation id.
   * @returns The map, if stored.
   */
  async readMap(mainSessionId: string): Promise<StudyMap | undefined> {
    return readJson<StudyMap>(join(this.studyDir, 'maps', `${mainSessionId}.json`))
  }

  /**
   * Store one session's learning map.
   * @param map - Map value.
   */
  async saveMap(map: StudyMap): Promise<void> {
    await writeJsonAtomic(join(this.studyDir, 'maps', `${map.mainSessionId}.json`), map)
  }
}
