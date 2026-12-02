import { useEffect, useState } from 'react';
import { FiSearch } from 'react-icons/fi';
import styles from '../styles/Places.module.css';

export function updatePlaceQuery(router, changes) {
  const query = { ...router.query };
  for (const [key, value] of Object.entries(changes)) {
    if (value) query[key] = value;
    else delete query[key];
  }
  return router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
}

export default function PlaceSearch({ value, onChange, label, className }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  function change(next) {
    setDraft(next);
    onChange(next);
  }
  return <div className={className || styles.search}>
    <FiSearch aria-hidden="true" size={18} />
    <input type="search" aria-label={label} placeholder={label} value={draft}
      onChange={e => change(e.target.value)} />
    {draft && <button type="button" onClick={() => change('')}>清除</button>}
  </div>;
}
