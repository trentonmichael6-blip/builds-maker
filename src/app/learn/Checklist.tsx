/* eslint css-modules/no-unused-class: off -- the beginner parts share one stylesheet */
import Progress from 'app/dim-ui/Progress';
import { useLocalSetting } from 'app/utils/local-setting';
import * as styles from './Learn.m.scss';

const steps: [id: string, text: string][] = [
  ['quest', 'Finish A Guardian Rises, the New Light quest'],
  ['ikora', 'Talk to Ikora Rey in the Tower'],
  ['cayde', 'Play Cayde’s Fate from the Timeline'],
  ['campaign', 'Start a free campaign: Shadowkeep or Beyond Light'],
  ['subclass', 'Try two different subclasses'],
  ['mods', 'Put a mod on every piece of armor'],
  ['attune', 'Attune to a weapon you want, in your Inventory'],
  ['ops', 'Play a Solo Ops or Fireteam Ops mission'],
  ['control', 'Play one Crucible match, or skip it'],
  ['xur', 'Visit Xûr between Friday and the Tuesday reset'],
];
const none: string[] = [];

/** Ticks stay in this browser. */
export default function Checklist() {
  const [done, setDone] = useLocalSetting<string[]>('bm-first-week', none);
  const count = steps.filter(([id]) => done.includes(id)).length;
  return (
    <section id="checklist" className={styles.checklist}>
      <h2>Your first week</h2>
      <Progress
        now={count}
        max={steps.length}
        label={
          count === steps.length
            ? 'All done. Nice work, Guardian.'
            : `${count} of ${steps.length} done`
        }
      />
      <ul>
        {steps.map(([id, text]) => (
          <li key={id}>
            <label>
              <input
                type="checkbox"
                checked={done.includes(id)}
                onChange={(e) =>
                  setDone(e.target.checked ? [...done, id] : done.filter((d) => d !== id))
                }
              />
              <span>{text}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className={styles.dim}>Any order is fine. Your ticks are saved in this browser.</p>
    </section>
  );
}
