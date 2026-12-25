import { useLocalSetting } from 'app/utils/local-setting';
import { useId } from 'react';
import { defaultSounds, play, soundKey } from './sounds';

export default function SoundSettings() {
  const [sounds, setSounds] = useLocalSetting(soundKey, defaultSounds);
  const id = useId();
  return (
    <section id="sounds">
      <h2>Sounds</h2>
      <div className="setting">
        <label>
          <input
            type="checkbox"
            checked={sounds.on}
            onChange={(e) => setSounds({ ...sounds, on: e.target.checked })}
          />{' '}
          Play sounds for buttons, saves and equips
        </label>
      </div>
      <div className="setting">
        <label htmlFor={id}>Volume </label>
        <input
          id={id}
          type="range"
          min={0}
          max={1}
          step={0.05}
          disabled={!sounds.on}
          value={sounds.volume}
          onChange={(e) => setSounds({ ...sounds, volume: Number(e.target.value) })}
          onPointerUp={() => play('success')}
        />
      </div>
    </section>
  );
}
