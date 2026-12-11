/**
 * Disk-space guard (spec M75): an import or export is refused when the free space left after it
 * would be under `MIN_FREE_DISK_MB`. Pure: the free space comes from `storage.freeSpace()`.
 */

const BYTES_PER_MB = 1_000_000;

/** True when `freeBytes` minus `writeBytes` stays at or over `minFreeMb` MB (1 MB = 1,000,000 bytes). */
export function enoughDiskSpace(freeBytes: number, writeBytes: number, minFreeMb: number): boolean {
  return freeBytes - writeBytes >= minFreeMb * BYTES_PER_MB;
}
