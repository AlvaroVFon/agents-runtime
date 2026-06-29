import { access, opendir, readFile } from 'node:fs/promises'

export class IdentityFileSystem {
  async listDirectories(path: string): Promise<string[]> {
    const dir = await this.openDir(path)
    const names: string[] = []
    for await (const entry of dir) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        names.push(entry.name)
      }
    }
    return names.sort()
  }

  async listMarkdownFiles(path: string): Promise<string[]> {
    const dir = await this.openDir(path)
    const names: string[] = []
    for await (const entry of dir) {
      if (entry.isFile() && entry.name.endsWith('.md')) {
        names.push(entry.name)
      }
    }
    return names.sort()
  }

  async readTextFile(path: string): Promise<string> {
    try {
      return await readFile(path, 'utf-8')
    } catch (err) {
      throw new Error(`Cannot read file: ${this.formatError(err)}`)
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      await access(path)
      return true
    } catch {
      return false
    }
  }

  private async openDir(path: string): Promise<Awaited<ReturnType<typeof opendir>>> {
    try {
      return await opendir(path)
    } catch (err) {
      throw new Error(`Cannot read directory: ${this.formatError(err)}`)
    }
  }

  private formatError(err: unknown): string {
    return err instanceof Error ? err.message : String(err)
  }
}
