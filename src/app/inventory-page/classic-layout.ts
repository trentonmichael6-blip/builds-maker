import { useLocalSetting } from 'app/utils/local-setting';

/** Whether to show DIM's original column layout instead of the Builds Maker one. */
export const useClassicLayout = () => useLocalSetting('bm-classic-inventory', false);
