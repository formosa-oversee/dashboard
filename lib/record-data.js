// Next embeds page props in HTML as well as in the JSON used for client navigation.
// EPA rows contain many identical fields. Keep one value dictionary per column
// and encode consecutive runs so both copies stay small without a runtime request.
export function packEpaRecords(records) {
  const fields = new Set(records.flatMap(Object.keys));
  const columns = [];
  for (const field of fields) {
    const values = [];
    const lookup = new Map();
    const runs = [];
    let previous = null;
    let repeats = 0;
    for (const record of records) {
      // Code 0 means this source row lacks the field. Null, empty strings and
      // numeric zero have distinct positive codes and round-trip unchanged.
      let code = 0;
      if (Object.hasOwn(record, field)) {
        const value = record[field];
        if (!lookup.has(value)) {
          values.push(value);
          lookup.set(value, values.length);
        }
        code = lookup.get(value);
      }
      if (code === previous) {
        repeats++;
      } else {
        if (repeats) runs.push(-repeats);
        runs.push(code);
        previous = code;
        repeats = 0;
      }
    }
    if (repeats) runs.push(-repeats);
    columns.push([field, values, runs]);
  }
  return { length: records.length, columns };
}

export function unpackEpaRecords({ length, columns }) {
  const records = Array.from({ length }, () => ({}));
  for (const [field, values, runs] of columns) {
    let index = 0;
    let code = 0;
    for (const entry of runs) {
      if (entry >= 0) code = entry;
      const end = index + (entry < 0 ? -entry : 1);
      if (code !== 0) {
        for (let i = index; i < end; i++) records[i][field] = values[code - 1];
      }
      index = end;
    }
  }
  return records;
}

// MOPS contains a mix of absolute URLs and bare hostnames.
export function companyWebsite(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || /[\s\\]/.test(value)) return null;
  const absolute = /^https?:\/\//i.test(value);
  if (!absolute && !/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(value)) return null;
  try {
    const url = new URL(absolute ? value : 'https://' + value);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
