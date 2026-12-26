import { act, read } from 'app/community/client';
import { SavedVersion } from './history';

export const getVersions = (id: string) =>
  read<{ versions: SavedVersion[] }>(`/versions/${encodeURIComponent(id)}`).then((r) => r.versions);
export const removeVersion = (id: string, version: string) =>
  act('DELETE', `/versions/${id}/${encodeURIComponent(version)}`);
