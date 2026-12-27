import { useEffect } from 'react';

let filled = '';
/** Goes along with what someone posts. The server turns it down when the box was filled in. */
export const trapped = () => (filled ? { website: filled } : {});

/** People can't see this box or tab to it. Programs that fill in every box give themselves away. */
export default function Trap() {
  useEffect(
    () => () => {
      filled = '';
    },
    [],
  );
  return (
    <label
      aria-hidden="true"
      style={{ position: 'absolute', left: -9999, width: 1, height: 1, overflow: 'hidden' }}
    >
      Website
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        onChange={(e) => {
          filled = e.target.value;
        }}
      />
    </label>
  );
}
