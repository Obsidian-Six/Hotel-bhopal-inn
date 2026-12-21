import React, { useEffect, useRef } from 'react';
import { mountTeam } from './teamApp';

// Hosts the staff team screens (plain JS, shared with the Daily Ops app) inside React.
export default function TeamMount({ mode, print }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return undefined;
    return mountTeam(ref.current, { mode, print });
  }, [mode, print]);
  return <div ref={ref} />;
}
