import { useLocalSetting } from 'app/utils/local-setting';

/** "New to Destiny" in the menu, until someone hides it. */
export const useStartLink = () => {
  const [hidden, setHidden] = useLocalSetting('bm-hide-start', false);
  return [!hidden, (show: boolean) => setHidden(!show)] as const;
};
