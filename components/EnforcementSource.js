import { Text, Link } from '@chakra-ui/react';
import { VT_SNAPSHOT_NOTE } from '../lib/enforcement';

export default function EnforcementSource({ snapshotDate, ...props }) {
  return (
    <Text fontSize="sm" color="gray.600" fontWeight="normal" {...props}>
      來源：Good Jobs First 整理的{' '}
      <Link href="https://violationtracker.goodjobsfirst.org/" isExternal textDecoration="underline">Violation Tracker</Link>
      {' 與 '}
      <Link href="https://violationtrackerglobal.goodjobsfirst.org/" isExternal textDecoration="underline">Violation Tracker Global</Link>
      {snapshotDate ? `（${snapshotDate} 快照），${VT_SNAPSHOT_NOTE}。` : '。'}
    </Text>
  );
}
