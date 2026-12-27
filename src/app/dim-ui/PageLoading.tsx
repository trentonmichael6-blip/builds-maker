import { manifestProgress$ } from 'app/manifest/download-progress';
import { RootState } from 'app/store/types';
import clsx from 'clsx';
import { Transition, Variants, motion } from 'motion/react';
import { useRef } from 'react';
import { useSelector } from 'react-redux';
import { useLocation } from 'react-router';
import { useSubscription } from 'use-subscription';
import { Loading } from './Loading';
import * as styles from './PageLoading.m.scss';
import Progress from './Progress';

const messageSelector = (state: RootState) => state.shell.loadingMessages.at(-1);

const animateVariants: Variants = {
  initial: { opacity: 0 },
  open: { opacity: 1 },
};
const animateTransition: Transition<number> = {
  duration: 0.1,
  delay: 0.5,
  ease: 'easeIn',
};

/**
 * This displays the page-level loading screen.
 */
export default function PageLoading() {
  const message = useSelector(messageSelector);
  const files = useSubscription(manifestProgress$);
  // Settings work before the gear has loaded, so nothing covers them
  const covers = !/\/settings\/?$/.test(useLocation().pathname);
  const nodeRef = useRef<HTMLDivElement>(null);
  return (
    covers &&
    Boolean(message) && (
      <motion.div
        ref={nodeRef}
        className={clsx('dim-page', styles.pageLoading)}
        initial="initial"
        animate="open"
        variants={animateVariants}
        transition={animateTransition}
      >
        <Loading message={message} />
        {files && (
          <div className={styles.files}>
            <Progress
              now={files.done}
              max={files.of}
              label={`${files.done} of ${files.of} item files from Bungie`}
            />
          </div>
        )}
      </motion.div>
    )
  );
}
