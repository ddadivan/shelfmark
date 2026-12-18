import { FOLDER_COLOUR, FOLDER_ICON, type FolderResponse } from '@shelfmark/contracts';

const STAMP = '2026-11-02T09:00:00.000Z';

/** The folders of the mocked library; the first one holds the link every lookup finds. */
export const MOCK_FOLDERS: FolderResponse[] = [
  {
    id: 'mock-reading',
    name: 'Reading',
    colour: FOLDER_COLOUR.Sage,
    icon: FOLDER_ICON.GraduationCap,
  },
  { id: 'mock-work', name: 'Work', colour: FOLDER_COLOUR.Ocean, icon: FOLDER_ICON.Briefcase },
  { id: 'mock-code', name: 'Code', colour: FOLDER_COLOUR.Plum, icon: FOLDER_ICON.Code },
].map((folder, position) => ({
  ...folder,
  parentId: null,
  highlighted: false,
  description: null,
  coverLinkId: null,
  coverUrl: null,
  position,
  pinned: false,
  linkCount: 3,
  createdAt: STAMP,
  updatedAt: STAMP,
}));
