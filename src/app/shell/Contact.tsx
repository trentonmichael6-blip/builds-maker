/* eslint css-modules/no-unused-class: off -- the reading pages share one stylesheet */
import { communityOnline } from 'app/community/client';
import CopyButton from 'app/dim-ui/CopyButton';
import StaticPage from 'app/dim-ui/StaticPage';
import { usePageTitle } from 'app/utils/hooks';
import { Link } from 'react-router';
import * as styles from './Legal.m.scss';
import { contactEmail } from './legal';

export default function Contact() {
  usePageTitle('Contact');
  return (
    <StaticPage className={styles.legal}>
      <h1>Contact</h1>
      <p>
        One person runs this site, so an answer can take a few days. The <Link to="/faq">FAQ</Link>{' '}
        covers the most common questions.
      </p>
      <h2>Email</h2>
      <p>
        <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
      </p>
      <p>
        <CopyButton text={contactEmail}>Copy the address</CopyButton>
      </p>
      <p>Never send a password. Nobody here will ask for one.</p>
      {communityOnline && (
        <>
          <h2>Something is broken</h2>
          <p>
            <Link to="/bug">Report a bug</Link>. You don&apos;t need to sign in.
          </p>
          <h2>You want a build</h2>
          <p>
            Post it in <Link to="/ideas">Build Ideas</Link>, where others can vote for it.
          </p>
        </>
      )}
    </StaticPage>
  );
}
