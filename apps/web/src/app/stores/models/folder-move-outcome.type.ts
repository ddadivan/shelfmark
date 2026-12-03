import type { FOLDER_MOVE_OUTCOME } from './folder-move-outcome.const';

export type FolderMoveOutcome = (typeof FOLDER_MOVE_OUTCOME)[keyof typeof FOLDER_MOVE_OUTCOME];
