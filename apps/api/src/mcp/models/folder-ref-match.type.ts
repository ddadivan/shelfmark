import type { FOLDER_REF_KIND } from './folder-ref-kind.const';

/** The result of `resolveFolderRef`. */
export type FolderRefMatch =
  | { kind: typeof FOLDER_REF_KIND.Found; id: string }
  | { kind: typeof FOLDER_REF_KIND.Missing }
  | { kind: typeof FOLDER_REF_KIND.Ambiguous };
