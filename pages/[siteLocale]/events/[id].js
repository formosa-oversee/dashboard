import { localizedPaths } from '../../../lib/locale-static';
import { getStaticPaths as originalPaths } from '../../events/[id]';
export { default, getStaticProps } from '../../events/[id]';
export const getStaticPaths = localizedPaths(originalPaths);
