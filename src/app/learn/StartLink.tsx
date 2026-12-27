/* eslint css-modules/no-unused-class: off -- the beginner parts share one stylesheet */
import { showUndo } from 'app/notifications/undo';
import { Link } from 'react-router';
import * as styles from './Learn.m.scss';
import { useStartLink } from './hidden';

/** The way in for new players, on the home page. */
export default function StartLink() {
  const [shown, setShown] = useStartLink();
  if (!shown) {
    return null;
  }
  return (
    <p className={styles.startLink}>
      <span>
        <b>New to Destiny?</b> Answer 3 quick questions and get an easy build.
      </span>
      <Link className="dim-button" to="/start">
        Start here
      </Link>
      <button
        type="button"
        className={styles.hide}
        onClick={() => {
          setShown(false);
          showUndo('It is off the home page and the menu', () => setShown(true));
        }}
      >
        Hide
      </button>
    </p>
  );
}
