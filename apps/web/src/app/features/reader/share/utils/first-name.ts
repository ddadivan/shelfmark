/** The first word of a display name (what a public page shows as "Shared by …"); `''` when none. */
export function firstName(name: string | null | undefined): string {
  const [word = ''] = (name ?? '').trim().split(/\s+/u);
  return word;
}
