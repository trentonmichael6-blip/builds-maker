import { useLocalSetting } from 'app/utils/local-setting';

/** "New to Destiny?" on the home page and in the menu, until someone hides it. */
export const useStartLink = () => {
  const [hidden, setHidden] = useLocalSetting('bm-hide-start', false);
  return [!hidden, (show: boolean) => setHidden(!show)] as const;
};
