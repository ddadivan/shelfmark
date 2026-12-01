import { FOLDER_REF_KIND } from '../models/folder-ref-kind.const';
import type { FolderRefMatch } from '../models/folder-ref-match.type';
import type { McpFolderNode } from '../models/mcp-folder-node.interface';
import { isUuid } from './tool-args';

const SEPARATOR = '/';
const PATH_JOIN = ' / ';

function key(text: string): string {
  return text.normalize('NFKC').trim().toLowerCase();
}

/** `Reading/ Rust` and `reading / rust` are the same path. */
function pathKey(text: string): string {
  return text.split(SEPARATOR).map(key).join(PATH_JOIN);
}

function pick(matches: readonly McpFolderNode[]): FolderRefMatch | null {
  if (matches.length === 1) return { kind: FOLDER_REF_KIND.Found, id: matches[0].id };
  return matches.length > 1 ? { kind: FOLDER_REF_KIND.Ambiguous } : null;
}

/**
 * Finds the folder a `folder` argument names among the user's live folders (callers pass only
 * those): an id, a full path as `list_folders` shows it, or a name that only one folder has.
 * Nothing is ever created; a name no live folder of the user has is `Missing`.
 */
export function resolveFolderRef(nodes: readonly McpFolderNode[], ref: string): FolderRefMatch {
  if (isUuid(ref)) {
    const byId = nodes.find((node) => node.id.toLowerCase() === ref.toLowerCase());
    return byId ? { kind: FOLDER_REF_KIND.Found, id: byId.id } : { kind: FOLDER_REF_KIND.Missing };
  }
  const wantedPath = pathKey(ref);
  const wantedName = key(ref);
  return (
    pick(nodes.filter((node) => pathKey(node.path) === wantedPath)) ??
    pick(nodes.filter((node) => key(node.name) === wantedName)) ?? {
      kind: FOLDER_REF_KIND.Missing,
    }
  );
}
