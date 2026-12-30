import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RoomSnapshot } from '@burst/room';

/** One small JSON file per room, so games survive a server restart. */
export class RoomStore {
  constructor(private readonly dir: string) {
    mkdirSync(dir, { recursive: true });
  }

  private path(code: string): string {
    if (!/^[A-Z0-9]+$/.test(code)) throw new Error('Bad room code');
    return join(this.dir, `${code}.json`);
  }

  save(snapshot: RoomSnapshot): void {
    const path = this.path(snapshot.code);
    writeFileSync(`${path}.tmp`, JSON.stringify(snapshot), { mode: 0o600 });
    renameSync(`${path}.tmp`, path); // A crash never leaves half a file
  }

  remove(code: string): void {
    rmSync(this.path(code), { force: true });
  }

  loadAll(): RoomSnapshot[] {
    return readdirSync(this.dir)
      .filter((f) => f.endsWith('.json'))
      .flatMap((f) => {
        try {
          const saved = JSON.parse(readFileSync(join(this.dir, f), 'utf8')) as RoomSnapshot;
          if (saved.schema === 1 && `${saved.code}.json` === f && Array.isArray(saved.members))
            return [saved];
        } catch {
          // Falls through to the removal below
        }
        console.warn(`Removing unreadable room file ${f}`);
        rmSync(join(this.dir, f), { force: true });
        return [];
      });
  }
}
