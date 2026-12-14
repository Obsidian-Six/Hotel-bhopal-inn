import { useEffect, useState } from 'react';
import axios from 'axios';
import config from '@/config';

// GET an admin-managed list (rooms, offers, gallery…). Keeps `fallback` if the request fails.
export default function useApi(path, fallback) {
  const [state, setState] = useState({ data: fallback, loading: true });
  useEffect(() => {
    let alive = true;
    axios.get(`${config.API_URL}${path}`, { timeout: 15000 })
      .then((r) => alive && setState({ data: r.data, loading: false }))
      .catch(() => alive && setState((s) => ({ ...s, loading: false })));
    return () => { alive = false; };
  }, [path]);
  return state;
}
